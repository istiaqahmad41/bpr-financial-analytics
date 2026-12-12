# BPR Financial Analytics Dashboard

A browser-based financial analytics dashboard for exploring business revenue, expenses, profitability, trends, and directional forecasts. It starts with a 5,000-row daily demo dataset, summarizes results into monthly KPIs, and supports importing your own financial CSV files.

> **Dataset note:** `data/bpr_alert_dataset_5000.csv` is the dashboard's default dataset copied from the supplied file. The separate `data/financial_data.csv` remains synthetic sample data used by the Python and Excel starter tooling. Confirm that financial data is reviewed and authorized before using it for decisions.

## Screenshots

Put screenshots in [`assets/screenshots/`](assets/screenshots/) in the repository. Suggested filenames:

- `overview.png` — dashboard overview
- `revenue-daily.png` — daily revenue and profit chart
- `profit-outlook.png` — forecast panel
- `multi-file-import.png` — CSV import page

To display a screenshot here, add the image file and uncomment or copy the matching Markdown:

```markdown
![BPR dashboard overview](assets/screenshots/overview.png)
```

Use the same pattern for the other images, changing the filename and description. PNG or JPG screenshots work well.

## What is included

- **Interactive dashboard:** responsive browser UI with a light default theme and persistent dark/light preferences, animated KPI values and chart transitions (respecting reduced-motion preferences), Overview, Customers, Products, Invoices, Expenses, and dedicated Import data views, reporting-period filters, revenue/profit KPIs, expense mix, financial trend chart, unusual-change alerts, month/quarter year-over-year comparisons, linear-trend forecast, CSV upload, and report/data exports. Import all six business files for product/customer/invoice analysis, use the earlier sales-and-expense pair, or upload the normalized financial CSV.
- **Customer directory:** loads 100 fictional demo customers from `data/customer_data.csv`. Import a customer CSV from the Customers page to replace the list for the current browser session.
- **In-app project guide:** open **Open the guide** from the dashboard sidebar for a styled, searchable walkthrough of the dashboard, CSV format, calculations, forecasting, and companion tools.
- **Excel:** `excel/Financial_Performance_Analytics.xlsx` with a formula-driven dashboard, monthly financial table, and charts. Rebuild it after changing the sample data.
- **Python:** standard-library analytics and forecasting scripts in `python/`; only workbook generation requires `openpyxl`.
- **SQL Server:** starter table and monthly performance view in `sql/schema.sql`, plus trend, expense-mix, and period-summary queries in `sql/analysis_queries.sql`.
- **Power BI:** DAX measures and setup notes in `powerbi/`.

## Run the dashboard

From this directory, start a local static server:

```powershell
py -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). The dashboard fetches `data/bpr_alert_dataset_5000.csv` by default, so use a local server instead of opening `index.html` directly.

Use **Import data** to load files in the browser. The normalized financial CSV must use these columns; its data header can appear after a summary section, and rows before it are ignored. Add an optional `customer_name` column to extract unique names for the Customers page.

```text
date,revenue,cogs,payroll,rent,marketing,software,other_expenses
```

For customer-aware data, put `customer_name` after `date`:

```text
date,customer_name,revenue,cogs,payroll,rent,marketing,software,other_expenses
```

`date` may use `YYYY-MM` or `YYYY-MM-DD`. Daily rows are rolled up monthly for the dashboard's overall KPIs and retained for charting. The Revenue & profitability chart and Profit outlook can use daily, monthly, or yearly intervals; daily is enabled only when the imported data contains complete daily revenue and expense values. Monthly-only rows are never spread or estimated into daily values. If `customer_name` is present, the Customers page groups rows by name, sums their `revenue`, and shows their latest date in the upload. Contact details and segments are not inferred; the table marks these accounts as found in the CSV. If the column is absent, a separately imported customer directory remains; names from a previous financial upload are reset to the built-in demo list to avoid stale attribution. All financial values should be nonnegative numeric amounts in one consistent currency. The dashboard calculates expenses as the sum of COGS and the listed operating-cost fields; net profit is revenue less those expenses.

The customer directory can also be loaded separately with its own CSV schema. The included 100 customer sample records remain fictional; their values are not linked to the financial dataset. A financial CSV with actual `customer_name` values instead populates the directory from its own rows. For a separate directory CSV, use these required columns:

```text
customer_name,email,segment,lifetime_value,last_activity,status
```

`lifetime_value` must be a nonnegative number, and `status` must be `Active`, `At risk`, or `Prospect`. The included customer names, values, and `.example` email addresses are fictional and are not linked to the financial dataset. Use **Import CSV** on the Customers page to load your own records; the imported list lasts until the page is reloaded. Download the included CSV from that page as a template. Recreate the 100 fictional records with `py python\generate_demo_customers.py`.

### Import business data

The **Import data** page accepts the expanded six-file workflow. Select exactly one CSV for each schema:

```text
sales.csv:     order_id,date,customer_id,product_id,quantity,unit_price,discount
customers.csv: customer_id,name,region,segment,signup_date
products.csv:  product_id,name,category,unit_cost,list_price
expenses.csv:  expense_id,date,department,category,vendor,amount
budget.csv:    month,department,category,budget_amount
invoices.csv:  invoice_id,order_id,issue_date,due_date,paid_date,amount
```

Dates use `YYYY-MM` or `YYYY-MM-DD` (budgets use `YYYY-MM`). Values must be nonnegative numeric amounts in one consistent currency. Discounts are percentage points from 0 to 100 (`15` means 15%). Customer and product IDs in sales must exist in their respective files; invoice order IDs must exist in sales.

Invoice amounts are recognized as revenue in the invoice issue month and replace sales-derived revenue for that order. Orders without invoices use their discounted sales-line total. Product revenue is allocated across an order's products in proportion to each discounted sales-line value; unit cost from `products.csv` supplies COGS on the sale month. `paid_date` drives collection status, and unpaid invoices past `due_date` are overdue as of today.

The Overview metrics use the resulting monthly revenue, product COGS, and expense actuals. The Revenue & profitability chart and linear projection can group complete daily inputs by day, month, or year; daily views are unavailable when any required revenue or expense inputs are only monthly. The Products page shows units, recognized revenue, COGS, and gross margin; the Invoices page shows collections and overdue balances; the Expenses page includes department/category actual-versus-budget comparisons. Budget categories use the existing mappings (Salaries→Payroll, Technology→Software, Logistics/Travel/Utilities→Travel & other); unrecognized detailed expense categories roll into Travel & other while retaining their original category in the department table.

Existing formats remain available: a normalized financial CSV on its own; or sales transactions (`date,revenue,cogs`) plus expense budgets (`month,category,amount,budget`), optionally accompanied by a monthly report (`Metric,Value`) for reconciliation. The earlier workflow still displays category budget variance. Files are parsed in the browser and are not uploaded or saved; reload the page to restore the default dataset.

## Unusual changes and year-over-year comparisons

The Overview checks the latest complete month against the immediately preceding month and flags expense increases of at least 30%, revenue drops of at least 25%, or net-profit-margin drops of at least 5 percentage points. Percent-change alerts require a nonzero previous-month baseline, and gaps between months are not treated as consecutive. The comparison table can show the same month or the same quarter from the previous year. It excludes the current calendar month when it is partial and only compares quarters when all three months are present for both years; if a quarter is incomplete, it uses the latest earlier complete matching quarter.

## Python analytics and workbook

Run the analytics summary and 3-month forecast:

```powershell
py python\analytics.py
py python\analytics.py --input data\financial_data.csv --horizon 6
```

Run the focused Python tests:

```powershell
py -m unittest discover -s python\tests
```

Install the Excel workbook dependency, then generate/update the workbook:

```powershell
py -m pip install -r requirements.txt
py python\build_workbook.py
```

Regenerate the deterministic sample dataset and workbook:

```powershell
py python\generate_sample_data.py
py python\build_workbook.py
```

`python/analytics.py` fits an ordinary least-squares line to up to the latest 12 monthly observations and projects the requested month horizon. The browser dashboard forecast uses the selected daily, monthly, or yearly interval (up to 90 daily or 12 monthly/yearly observations) and offers 3-, 6-, or 12-period horizons. Neither forecast models seasonality, uncertainty, one-off events, or external drivers; treat them as directional baselines, not a budget or financial advice.

## SQL Server

1. Create a database and run `sql\schema.sql`.
2. Load `data\financial_data.csv` into `dbo.MonthlyFinancials`, mapping the date to `MonthStart` and the expense fields to their matching columns.
3. Run statements from `sql\analysis_queries.sql` and adjust the example date range.

The SQL view provides monthly total expenses, gross profit, net profit, and net profit margin. The included SQL files target Microsoft SQL Server.

## Power BI

1. Import `dbo.MonthlyFinancials` from SQL Server, or import the CSV directly.
2. Create a calendar table and mark its `Date` column as the date table. Add `YearMonth` as a sortable year-month label and relate it to `MonthlyFinancials[MonthStart]`.
3. Add the measures in `powerbi\financial_measures.dax`.
4. Suggested report layout: KPI cards for Revenue, Net Profit, and Net Profit Margin; a monthly line chart for Revenue and Net Profit; a category bar/donut for expenses; a slicer for date; and a YoY growth card.

The report model should use one currency and consistent month-start dates. DAX measure definitions are provided as copyable expressions; create each measure separately in Power BI.
