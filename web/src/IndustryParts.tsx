import { useEffect, useState } from "react";
import { type Destination, type IndustryData, loadDestinations } from "./data.ts";
import { SourceLink } from "./Facilities.tsx";
import { plain } from "./home-logic.ts";
import { buyers, explainOil, line, monthName, perKilo, percentChange, priceNow, tonnes, usd, valueLegend, valueShade } from "./industry-logic.ts";
import { LineChart } from "./LineChart.tsx";
import { signed } from "./logic.ts";

const PSA = <a href="https://openstat.psa.gov.ph">Philippine Statistics Authority, OpenSTAT</a>;

export function People({ data }: { data: IndustryData }) {
  const find = (id: string) => data.people.find((item) => item.id === id)!;
  const link = (id: string) => <SourceLink source={data.sources.get(find(id).figure.source)!} />;
  const [livelihood, farmers, poor, everyone] = ["livelihood", "registered-farmers", "poor-farmers", "poor-filipinos"].map(find) as [ReturnType<typeof find>, ...ReturnType<typeof find>[]];
  const provinces = data.latest.places.filter((place) => place.kind === "province");
  const growing = provinces.filter((place) => place.harvestTonnes).length;
  const year = (iso: string) => iso.slice(0, 4);
  return (
    <>
      <ul className="cards">
        <li><p className="figure">{livelihood.figure.value / 1e6} <span>million</span></p><h3>{livelihood.label}</h3><p>{livelihood.about}</p><p className="from">{link("livelihood")}</p></li>
        <li><p className="figure">{(farmers!.figure.value / 1e6).toFixed(2)} <span>million</span></p><h3>{farmers!.label}</h3><p>{farmers!.about}</p><p className="from">{link("registered-farmers")}, {year(farmers!.figure.asOf)}. <a href="../#reports">Compare the numbers</a></p></li>
        <li><p className="figure">{growing} <span>provinces</span></p><h3>Where coconuts are harvested</h3><p>With a harvest recorded in {data.latest.year}. Some cities that are counted on their own are not included.</p><p className="from">Counted from {PSA}. <a href="../explore/">See each one</a></p></li>
      </ul>
      <div className="poverty">
        <div>
          <p className="headline">Farmers are far more likely to be poor</p>
          <p className="body">{poor!.about} A government study reported in the news puts it above 60% for coconut farmers and workers (<SourceLink source={data.sources.get("philstar-biodiesel")!} />). We have not found the study itself.</p>
        </div>
        <div>
          {[poor!, everyone!].map((item, i) => (
            <div key={item.id} className="rate"><p><b>{item.figure.value}%</b> {item.label.toLowerCase().replace("filipinos", "Filipinos")}</p><div className="use-track"><i style={{ width: `${item.figure.value}%`, background: i ? "var(--rule-strong)" : undefined }} /></div></div>
          ))}
          <p className="small">{year(poor!.figure.asOf)}. Philippine Statistics Authority: <a href={data.sources.get(poor!.figure.source)!.url}>farmers</a> and <a href={data.sources.get(everyone!.figure.source)!.url}>all Filipinos</a>. {everyone!.about}</p>
        </div>
      </div>
    </>
  );
}

export function Parts({ data }: { data: IndustryData }) {
  const newest = data.years.at(-1)!;
  const used = [...new Set(data.parts.flatMap((part) => part.products.map((product) => product.source)))];
  return (
    <>
      <ol className="part-list">
        {data.parts.map((part, i) => (
          <li key={part.id}>
            <h3><span className="number">{i + 1}</span>{part.name}</h3><p>{part.about}</p>
            <dl>
              {part.products.map((product) => {
                const sold = product.exportGroup ? newest.products[product.exportGroup] : undefined;
                return <div key={product.name}><dt>{product.name}</dt><dd>{product.use}{sold && <span className="tag">{usd(sold.usd)} exported</span>}</dd></div>;
              })}
            </dl>
          </li>
        ))}
      </ol>
      <p className="small">Export values are for {newest.year}, from {PSA}. It groups the other products together, so their exports cannot be shown one by one. Activated carbon can also be made from other materials. Products and uses: {used.map((id, i) => <span key={id}>{i > 0 && ", "}<SourceLink source={data.sources.get(id)!} /></span>)}.</p>
    </>
  );
}

export function Buyers({ data }: { data: IndustryData }) {
  const newest = data.years.at(-1)!.year;
  const [year, setYear] = useState(newest);
  const [product, setProduct] = useState("");
  const [loaded, setLoaded] = useState<{ year: number; list: Destination[] } | "failed" | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let current = true;
    loadDestinations(year).then((list) => { if (current) setLoaded({ year, list }); }, () => { if (current) setLoaded("failed"); });
    return () => { current = false; };
  }, [year]);
  if (loaded === "failed") return <p className="empty" role="alert">These figures did not load. <button type="button" className="plain" onClick={() => { setLoaded(null); setYear(newest); }}>Go back to {newest}</button></p>;
  if (!loaded) return <p className="empty">Loading the figures.</p>;

  const list = buyers(loaded.list, product);
  const name = product ? data.products.find((item) => item.id === product)!.name : "All coconut products";
  const values = new Map(list.map((item) => [item.code, item.amount.usd]));
  const names = new Map(list.map((item) => [item.code, item.name]));
  const [width, height] = data.world.size;
  const home = data.world.shapes.find((shape) => shape.code === "608")!.at;
  const top = list.slice(0, 5).flatMap((item, i) => { const shape = data.world.shapes.find((candidate) => candidate.code === item.code); return shape ? [{ ...item, rank: i + 1, at: shape.at }] : []; });
  const shown = all ? list : list.slice(0, 10);
  const five = list.slice(0, 5).reduce((sum, item) => sum + item.share, 0);
  const total = list.reduce((sum, item) => sum + item.amount.usd, 0);
  return (
    <>
      <div className="filters">
        <label>Product<select value={product} onChange={(event) => setProduct(event.target.value)}><option value="">All coconut products</option>{data.products.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Year<select value={year} onChange={(event) => setYear(Number(event.target.value))}>{[...data.years].reverse().map((item) => <option key={item.year}>{item.year}</option>)}</select></label>
      </div>
      {list.length === 0 ? <p className="empty">PSA lists no figure for {name.toLowerCase()} in {loaded.year}.</p> : (
        <div className="trade">
          <div>
            <p className="lead" aria-live="polite">{name}, {loaded.year}: <b>{usd(total)}</b> to {list.length} {list.length === 1 ? "country or territory" : "countries and territories"}.{list.length > 5 && ` The top five bought ${five.toFixed(0)}%.`}</p>
            <svg className="world" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`World map of buyers of ${name.toLowerCase()} in ${loaded.year}. The table has the same figures.`}>
              {data.world.shapes.filter((shape) => shape.d).map((shape) => (
                <path key={shape.code + shape.name} d={shape.d} fill={shape.code === "608" ? "#0b7f42" : valueShade(values.get(shape.code))}><title>{shape.code === "608" ? "Philippines" : `${names.get(shape.code) ?? shape.name}: ${values.has(shape.code) ? usd(values.get(shape.code)!) : "none listed"}`}</title></path>
              ))}
              {top.map(({ rank, at }) => <path key={rank} className="route" d={`M${home[0]} ${home[1]}Q${(home[0] + at[0]) / 2} ${Math.min(home[1], at[1]) - Math.abs(home[0] - at[0]) * 0.18} ${at[0]} ${at[1]}`} />)}
              {[...top].reverse().map(({ rank, at }) => <g key={rank} className="stop" transform={`translate(${at[0]} ${at[1]})`}><circle r="12" /><text>{rank}</text></g>)}
            </svg>
            <ul className="legend"><li><i style={{ background: "#0b7f42" }} />Philippines</li>{valueLegend().map((item) => <li key={item.text}><i style={{ background: item.colour }} />{item.text}</li>)}</ul>
          </div>
          <div>
            <table>
              <thead><tr><th scope="col">Bought by</th><th scope="col">Value</th><th scope="col">Share</th></tr></thead>
              <tbody>{shown.map((item, i) => (
                <tr key={item.name}><th scope="row"><span className="place">{i + 1}</span>{item.name}</th><td>{usd(item.amount.usd)}<span className="bar"><i style={{ width: `${(item.amount.usd / list[0]!.amount.usd) * 100}%` }} /></span></td><td>{item.share < 0.1 ? "Under 0.1" : item.share.toFixed(1)}%</td></tr>
              ))}</tbody>
            </table>
            {list.length > 10 && <button type="button" className="plain" onClick={() => setAll(!all)}>{all ? "Show the top 10" : `Show all ${list.length}`}</button>}
          </div>
        </div>
      )}
    </>
  );
}

const STACK = [{ name: "Coconut oil", ids: ["coconut-oil"], slot: 0 }, { name: "Desiccated coconut", ids: ["desiccated-coconut"], slot: 1 }, { name: "Copra meal and other coconut products", ids: ["copra-meal", "other-coconut"], slot: 2 }];

export function Money({ data }: { data: IndustryData }) {
  const { years } = data;
  const newest = years.at(-1)!;
  const [chosen, setChosen] = useState(newest.year);
  const at = years.findIndex((item) => item.year === chosen);
  const [now, before] = [years[at]!, years[at - 1]];
  const top = Math.max(...years.map((item) => item.total.usd));
  const record = newest.total.usd === top;
  const amount = (item: typeof newest, ids: string[]) => ids.reduce((sum, id) => sum + (item.products[id]?.usd ?? 0), 0);
  return (
    <>
      <div className="earn">
        <div>
          <p className="eyebrow">Coconut exports, {newest.year}</p>
          <p className="figure">{usd(newest.total.usd).replace(" billion", "")} <span>billion</span></p>
          <p className="body">{record ? `The most in any year since ${years[0]!.year}, before allowing for inflation. ` : ""}That was {newest.shareOfAllExportsPercent.toFixed(1)}% of everything the Philippines exported.</p>
          <p className="body"><strong>Price matters more than volume.</strong> {explainOil(years.at(-2)!, newest)}</p>
        </div>
        <div>
          <p className="lead" aria-live="polite">{chosen}: <b>{usd(now.total.usd)}</b>, {now.shareOfAllExportsPercent.toFixed(1)}% of all exports</p>
          <div className="columns" role="group" aria-label="Coconut exports for each year. Select a year to see it in the table.">
            {years.map((item) => (
              <button key={item.year} type="button" aria-pressed={item.year === chosen} aria-label={`${item.year}: ${usd(item.total.usd)}`} title={`${item.year}: ${usd(item.total.usd)}`} onClick={() => setChosen(item.year)}>
                <span className="column">{[...STACK].reverse().map((part) => <i key={part.name} className={`s${part.slot}`} style={{ height: `${(amount(item, part.ids) / top) * 100}%` }} />)}</span>
                <span className={item.year % 5 === 0 ? "at" : "at quiet"}>{item.year}</span>
              </button>
            ))}
          </div>
          <ul className="legend">{STACK.map((part) => <li key={part.name}><i className={`s${part.slot}`} style={{ background: "var(--series)" }} />{part.name}</li>)}</ul>
        </div>
      </div>
      <div className="section-head sub"><h3>Product by product, {now.year}</h3><label className="year">Year<select value={chosen} onChange={(event) => setChosen(Number(event.target.value))}>{[...years].reverse().map((item) => <option key={item.year}>{item.year}</option>)}</select></label></div>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">Product</th><th scope="col">Value</th>{before && <th scope="col">Change from {before.year}</th>}<th scope="col">Weight shipped</th><th scope="col">Price a kilo</th></tr></thead>
          <tbody>
            {data.products.map((product) => {
              const [figure, old] = [now.products[product.id], before?.products[product.id]];
              return (
                <tr key={product.id}><th scope="row">{product.name}<span className="why">{product.about}</span></th>
                  {figure ? <><td>{usd(figure.usd)}</td>{before && <td>{old ? signed(percentChange(old.usd, figure.usd)) : "No earlier figure"}</td>}<td>{tonnes(figure.tonnes)}</td><td>${perKilo(figure).toFixed(2)}</td></>
                    : <td colSpan={before ? 4 : 3} className="none">No figure listed</td>}
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><th scope="row">All coconut products<span className="why">Without activated carbon</span></th><td>{usd(now.total.usd)}</td>{before && <td>{signed(percentChange(before.total.usd, now.total.usd))}</td>}<td>{tonnes(now.total.tonnes)}</td><td /></tr></tfoot>
        </table>
      </div>
      <p className="small">{PSA}, updated {new Date(data.updated).toLocaleDateString("en", { dateStyle: "long" })}. Values are in US dollars, before freight and insurance. Weights include packaging. Price a kilo and shares are our own calculation.</p>
    </>
  );
}

export function Farm({ data }: { data: IndustryData }) {
  const copra = data.prices.find((item) => item.id === "copra")!;
  const { year, month, isHighest, lowest, change, firstYear } = priceNow(copra);
  const years = copra.yearly.map((item) => item.year);
  const oil = data.years.filter((item) => item.year >= firstYear && item.year <= years.at(-1)!).map((item) => ({ year: item.year, value: perKilo(item.products["coconut-oil"]!) }));
  const price = (value: number) => value.toFixed(2);
  return (
    <>
      <p className="headline">₱{price(year.price)} a kilo of copra in {year.year}. ₱{price(month.price)} by {monthName(month.month)}.</p>
      <p className="body wide">Copra is dried coconut meat. Farmers sell it to traders and oil mills. {isHighest && `The ${year.year} average was the highest since ${firstYear}. `}The newest price is {Math.abs(change).toFixed(0)}% {change < 0 ? "below" : "above"} it. In {lowest.year} a kilo brought only ₱{price(lowest.price)}.</p>
      <div className="pair">
        <div><h3>What farmers were paid</h3><p>Copra, pesos a kilo</p><LineChart series={[{ id: "copra", name: "Copra", slot: 1, segments: line(copra.yearly.map((item) => ({ year: item.year, value: item.price }))) }]} years={years} unit="pesos a kilo" label="Average price farmers were paid for copra" height={280} show={price} /></div>
        <div><h3>What foreign buyers paid</h3><p>Coconut oil, US dollars a kilo</p><LineChart series={[{ id: "oil", name: "Coconut oil", slot: 0, segments: line(oil) }]} years={years} unit="US dollars a kilo" label="Average export price of coconut oil" height={280} show={price} /></div>
      </div>
      <p className="small">Compare the ups and downs, not the height of the lines. One is in pesos for copra, the other in dollars for oil, and it takes more than a kilo of copra to make a kilo of oil.</p>
      <details className="values"><summary>See the figures as a table</summary>
        <div className="scroll"><table><thead><tr><th scope="col">Year</th><th scope="col">Copra, farm price</th><th scope="col">Coconut oil, export price</th></tr></thead>
          <tbody>{[...copra.yearly].reverse().map((item) => { const sold = oil.find((point) => point.year === item.year); return <tr key={item.year}><th scope="row">{item.year}</th><td>₱{price(item.price)}</td><td>{sold ? `$${price(sold.value)}` : "No figure"}</td></tr>; })}</tbody></table></div>
      </details>
      <p className="small">Farm price: national average for copra corriente, {PSA}. Export price: value divided by weight, our own calculation from PSA figures. {plain(data.latest.places.find((place) => place.id === "philippines")!.harvestTonnes!)} tonnes of coconuts, with husk, were harvested in {data.latest.year}.</p>
    </>
  );
}
