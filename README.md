# Alternative Macro & Economic Indices (15 Leading Indicators + MCP)

**15 leading alternative macro indices (Big Mac, Lipstick, US Credit Card Delinquency, Cocoa, AI Grid Load & more) + Z-Scores, 4-dimension regime radar, and 2001–2022 crisis similarity — engineered by [Stalter](https://stalter.work/en/index).**

- **Interactive English Macro Terminal**: [https://stalter.work/en/index](https://stalter.work/en/index)
- **API Docs**: [https://stalter.work/en/index/api](https://stalter.work/en/index/api)

Runs in **two modes** out of the box with zero external API keys required:
1. **Standard Run (Dataset Export)**: Export clean CSV / Excel / JSON tables for spreadsheets, BI dashboards, n8n, or Make.
2. **Standby Mode + Remote MCP Server (`/mcp`)**: Plug directly into Claude Code, Cursor, Claude Desktop, or custom AI agents with automatic Pay-Per-Event billing.

---

## 15 Leading Alternative Indicators Across 4 Dimensions

| Dim | Category | Slug | Official Indicator Name |
| :---: | :--- | :--- | :--- |
| 1 | `consumer` | `lipstick` | Lipstick Index |
| 1 | `consumer` | `underwear` | Men's Underwear Index |
| 1 | `consumer` | `rv-leisure` | RV & Leisure Durable Index |
| 1 | `consumer` | `alcohol-scissors` | Champagne Index & US Alcohol Trading-Down |
| 2 | `manufacturing` | `cardboard` | Cardboard Box Index |
| 2 | `manufacturing` | `heavy-truck` | Heavy Truck & Freight Index |
| 2 | `manufacturing` | `electricity-pulse` | US Industrial Electricity & AI Grid Load |
| 2 | `manufacturing` | `skyscraper` | Skyscraper & Commercial Construction Index |
| 3 | `commodities` | `bigmac` | Big Mac Index |
| 3 | `commodities` | `copper-gold` | Copper-to-Gold Ratio |
| 3 | `commodities` | `gold-oil` | Gold-to-Oil Ratio & Stagflation Radar |
| 3 | `commodities` | `breakfast-inflation` | US Egg & Coffee Inflation (Breakfast Index) |
| 4 | `labor-credit` | `quits-confidence` | JOLTS Quits vs. Layoffs Confidence Index |
| 4 | `labor-credit` | `vegas-credit` | US Credit Card Delinquency & Revolving Debt |
| 4 | `labor-credit` | `comfort-food` | Global Cocoa Price & Chocolate Shrinkflation |

---

## Pay-Per-Event (PPE) Pricing

You are charged **only after** a request succeeds (`200 OK`). Standby health probes and validation errors are never billed.

| Event | Trigger | Price (USD) |
| :--- | :--- | :---: |
| `apify-actor-start` | Charged once per Standard Run start | `$0.001` |
| `catalog-query` | `list_catalog` / `list_macro_indicators` | `$0.0005` |
| `index-series-standard` | `get_index_series` / `get_indicator_series` (`limit` 1–36) | `$0.003` |
| `index-series-deep` | `get_index_series` / `get_indicator_series` (`limit` 37–120) | `$0.008` |
| `category-or-regime` | `get_category_series` or `get_regime_summary` | `$0.005` |
| `crisis-similarity` | `get_crisis_similarity` / `analyze_crisis_similarity` | `$0.010` |
| `batch-matrix-item` | `get_batch_matrix` (per indicator slug returned) | `$0.0025` |

> **Heavy volume or recurring backtests?** Consider our flat monthly plans on **[RapidAPI Hub](https://rapidapi.com/stalter-stalter-default/api/alternative-macro-economic-indices)**: Free Basic (`$0`), Pro (`$3.99/mo` · 3,000 req/mo), or Ultra (`$9.99/mo` · 20,000 req/mo).

---

## Standby MCP Tools (`/mcp`)

Connect any Streamable HTTP MCP client using your Apify Actor Standby URL:

- `list_macro_indicators(category?)`
- `get_indicator_series(slug, limit?, month?, as_of?, from_month?, to_month?)`
- `get_category_series(category, limit?, month?, as_of?, from_month?, to_month?)`
- `get_macro_regime_radar(category?, month?, as_of?)`
- `analyze_crisis_similarity(month?, as_of?)`

---

## Data Policy, Attributions & Links

- **Zero Synthetic Data Policy**: Built on U.S. government public-domain feeds (`FRED®`, Fed Board H.10 FX, BLS/JOLTS, BEA, U.S. Census, EIA, DOT, SEC EDGAR XBRL) and CC BY 4.0 datasets (*The Economist* Big Mac Index, World Bank Pink Sheet Gold). Restricted raw third-party spot quotes are redacted.
- **Interactive Dashboard**: [https://stalter.work/en/index](https://stalter.work/en/index)
- **Developer Docs**: [https://stalter.work/en/index/api](https://stalter.work/en/index/api)
- **OpenAPI Spec & Notebooks**: [https://github.com/nkcDuck/altmacro-quant-api](https://github.com/nkcDuck/altmacro-quant-api)
- **Monthly API Plans (RapidAPI)**: [https://rapidapi.com/stalter-stalter-default/api/alternative-macro-economic-indices](https://rapidapi.com/stalter-stalter-default/api/alternative-macro-economic-indices)

*This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. Contains data adapted from The Economist Big Mac Index dataset (CC BY 4.0) and World Bank Commodity Price Data (The Pink Sheet, CC BY 4.0). Derived indices incorporate IMF Primary Commodity Price System series retrieved via FRED; IMF does not endorse this product. Corporate revenue fundamentals are parsed from public U.S. SEC EDGAR XBRL filings. For macroeconomic, statistical, and quantitative research purposes only; not investment advice.*
