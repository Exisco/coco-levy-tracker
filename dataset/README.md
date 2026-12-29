---
license: cc0-1.0
language:
- en
pretty_name: Philippine coconuts and the coco levy
tags:
- philippines
- government
- agriculture
- coconut
- public-finance
configs:
- config_name: harvest
  data_files: data/harvest.csv
- config_name: exports
  data_files: data/exports.csv
- config_name: farm_prices
  data_files: data/farm_prices.csv
- config_name: coconut_authority_money
  data_files: data/coconut_authority_money.csv
- config_name: coconut_authority_documents
  data_files: data/coconut_authority_documents.csv
- config_name: sources
  data_files: data/sources.csv
---

# Philippine coconuts and the coco levy

Figures on coconut harvests, exports, farm prices, and the money given to the Philippine Coconut Authority. Collected by the Coco Levy Tracker, a project of [BetterGov.ph](https://bettergov.ph).

> **Independent and unofficial.** This is our reading of published records, not an official record.

| Table | Holds | Source |
| --- | --- | --- |
| `harvest` | Harvest, bearing trees and planted area by province, from 2010 | Philippine Statistics Authority |
| `exports` | Value and weight by product, country and year, from 2000 | Philippine Statistics Authority |
| `farm_prices` | What farmers were paid for copra and mature coconuts, by month, from 2010 | Philippine Statistics Authority |
| `coconut_authority_money` | National budget and coco levy money, by year, with a link to each record | Budget laws and the Authority's reports |
| `coconut_authority_documents` | Links to the Authority's own budgets, audits and spending reports | Philippine Coconut Authority |
| `sources` | Every source used by the project | |

## Read before using

- The Authority's reports are mostly scanned pages. The money figures were read from them by eye. Program amounts add up to each year's total from 2023.
- An empty cell means no figure was found. It does not mean zero.
- Some provinces were counted differently in some years. The project's `notes.json` lists them.
- Export values are US dollars, before freight and insurance. Activated carbon can be made from other materials, so leave it out of coconut totals.
- `national budget, received` can hold money approved in earlier years.
- The documents themselves are not copied here.
