import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { VIEW_MEASURES } from "../web/src/logic.ts";
import type { ViewMeasure } from "../web/src/data.ts";
import type { Data } from "./data.ts";
import { AskAgain, coconutExports, coconutHistory, compareYears, EXPORT_IDS, findPlaces, industry, INDUSTRY_TOPICS, levyMoney, rankPlaces, TOPICS } from "./tools.ts";

const INSTRUCTIONS = `Open data on Philippine coconuts and the coco levy trust fund, from the Coco Levy Tracker, a project of BetterGov.ph.

When you use it:
- Name the source and year of each figure, and link the source when there is one.
- Say how far a figure can be trusted. "official" is from the responsible agency or the law. "reported" is from news or NGO reports and not confirmed by the agency. "calculated" was worked out by this project.
- Pass on notes that affect the answer. Years marked countedDifferently must not be compared with the others.
- When a figure is missing, say it was not found. Do not estimate it, and do not say the money was not used.
- Levy money released to each region has not been published anywhere this project could find.`;

const measure = z.enum(VIEW_MEASURES as [ViewMeasure, ...ViewMeasure[]]).default("harvestTonnes").describe("harvestTonnes (with husk), bearingTrees, areaHectares, or treesPerKm2");
const inRegion = z.string().max(80).optional().describe("Only places in this region, by name or id, such as Bicol");
const yearNumber = z.number().int();

export function createServer(version: string, load: () => Promise<Data>): McpServer {
  const server = new McpServer({ name: "coco-levy-tracker", title: "Coco Levy Tracker", version }, { instructions: INSTRUCTIONS });
  const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const answer = async (work: (data: Data) => unknown) => {
    try {
      return { content: [{ type: "text" as const, text: JSON.stringify(work(await load())) }] };
    } catch (error) {
      if (!(error instanceof AskAgain)) throw error;
      return { content: [{ type: "text" as const, text: error.message }], isError: true };
    }
  };

  server.registerTool("find_places", {
    title: "Find places", annotations,
    description: "Find Philippine provinces, cities and regions and their ids. With no query it lists every region. The other tools accept names too, so use this only when a name is unclear or you need the provinces in a region.",
    inputSchema: z.object({ query: z.string().max(80).optional().describe("All or part of a name"), region: inRegion }),
  }, (input) => answer((data) => findPlaces(data, input)));

  server.registerTool("get_coconut_history", {
    title: "Coconut figures by year", annotations,
    description: "Coconut harvest, bearing trees, planted area or tree density for up to 6 places, for each year, with the change from the year before. Use Philippines for the national total.",
    inputSchema: z.object({ places: z.array(z.string().max(80)).min(1).max(6).describe("Names or ids, such as Quezon"), measure, from: yearNumber.optional().describe("First year. Leave out for all years"), to: yearNumber.optional().describe("Last year") }),
  }, (input) => answer((data) => coconutHistory(data, input)));

  server.registerTool("rank_places", {
    title: "Rank places", annotations,
    description: "Rank provinces and cities, or regions, by a coconut measure in one year, with each one's share of the country.",
    inputSchema: z.object({ measure, year: yearNumber.optional().describe("Leave out for the newest year"), region: inRegion, group: z.enum(["provinces", "regions"]).default("provinces"), order: z.enum(["highest", "lowest"]).default("highest"), limit: z.number().int().min(1).max(90).default(10) }),
  }, (input) => answer((data) => rankPlaces(data, input)));

  server.registerTool("compare_years", {
    title: "Biggest rises and falls", annotations,
    description: "The provinces and cities whose coconut figures rose or fell most between two years. Places counted differently in either year are left out.",
    inputSchema: z.object({ measure, from: yearNumber, to: yearNumber, region: inRegion, limit: z.number().int().min(1).max(20).default(6).describe("How many rises and how many falls") }),
  }, (input) => answer((data) => compareYears(data, input)));

  server.registerTool("get_levy_money", {
    title: "Coco levy money", annotations,
    description: "The coco levy trust fund, with sources. Topics: fund (balance and minimum yearly release), programs (each program's share by law and how much agencies are reported to have used), by-year, coconut-authority (its national budget by year, and the levy money it was given and paid out), regional-budget (planned money by region, one program only), facilities (processing plants the levy paid for, and where), reports-due (what the law says must be reported), conflicting-figures (such as how many farmers are registered).",
    inputSchema: z.object({ topic: z.enum(TOPICS), place: z.string().max(80).optional().describe("Only for regional-budget and facilities: a province or region") }),
  }, (input) => answer((data) => levyMoney(data, input)));

  server.registerTool("get_coconut_exports", {
    title: "Coconut exports", annotations,
    description: "Philippine coconut exports from 2000: value, weight and price a kilo. Give a year to see which countries bought the most. Leave it out for every year. Can be narrowed to one product or one country.",
    inputSchema: z.object({ year: yearNumber.optional(), product: z.enum(EXPORT_IDS).optional().describe("Leave out for all coconut products together"), country: z.string().max(80).optional().describe("A buyer, such as Netherlands"), limit: z.number().int().min(1).max(100).default(10).describe("How many countries") }),
  }, (input) => answer((data) => coconutExports(data, input)));

  server.registerTool("get_coconut_industry", {
    title: "The coconut industry", annotations,
    description: "Background on the industry. Topics: people (farmers, livelihoods and poverty), products (what is made from each part of the coconut), farm-prices (what farmers were paid for copra and whole coconuts, by year and month).",
    inputSchema: z.object({ topic: z.enum(INDUSTRY_TOPICS) }),
  }, (input) => answer((data) => industry(data, input)));

  return server;
}
