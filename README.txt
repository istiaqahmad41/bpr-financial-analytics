BPR FINANCIAL ANALYTICS DASHBOARD
================================

A browser-based financial dashboard for exploring revenue, expenses, profitability, trends, and directional forecasts. The dashboard starts with a 5,000-row daily demo dataset and supports importing your own financial CSV files.

IMPORTANT FOR GITHUB
--------------------
GitHub automatically displays README.md on the repository home page. This README.txt is a plain-text copy. To use it as the GitHub project description, copy its content into README.md, or rename it to README.md.

FEATURES
--------
- Responsive financial dashboard with a light default theme.
- Overview metrics for revenue, expenses, net profit, and profit margin.
- Daily, monthly, and yearly revenue and profitability charts.
- Daily, monthly, and yearly profit outlook with adjustable forecast horizons.
- Customers, Products, Invoices, Expenses, and Import data pages.
- CSV import for normalized financial data and multi-file business data.
- Alerts for unusual monthly changes and year-over-year comparisons.
- CSV exports, Python analytics tools, Excel workbook, SQL Server examples, and Power BI measures.

SCREENSHOTS
-----------
Put screenshot image files in:

    assets/screenshots/

Suggested filenames:

    overview.png
    revenue-daily.png
    profit-outlook.png
    multi-file-import.png

After adding an image, put a Markdown image reference in README.md, for example:

    ![BPR dashboard overview](assets/screenshots/overview.png)

GitHub renders README.md as Markdown; README.txt will show this line as plain text.

RUN THE DASHBOARD
-----------------
Install Python 3, open a terminal in the project folder, and run:

    py -m http.server 8000

Then open:

    http://localhost:8000

Run the local server instead of opening index.html directly, because the dashboard loads its default CSV with a browser fetch request.

CSV IMPORT
----------
The normalized financial CSV uses these columns:

    date,revenue,cogs,payroll,rent,marketing,software,other_expenses

Dates can be YYYY-MM or YYYY-MM-DD. Daily charting is available only when the imported revenue and expense values are complete daily records. Monthly data is not estimated or spread across days.

For expanded business analysis, import one CSV for each of these six files:

    sales.csv:     order_id,date,customer_id,product_id,quantity,unit_price,discount
    customers.csv: customer_id,name,region,segment,signup_date
    products.csv:  product_id,name,category,unit_cost,list_price
    expenses.csv:  expense_id,date,department,category,vendor,amount
    budget.csv:    month,department,category,budget_amount
    invoices.csv:  invoice_id,order_id,issue_date,due_date,paid_date,amount

IDs must match between related files. Discounts are percentage points from 0 to 100. Invoice amounts replace sales-derived revenue for invoiced orders; orders without invoices use their discounted sales totals.

The earlier sales-and-expense workflow and normalized CSV format are also supported. Imported files are processed in the browser and are not uploaded or saved. Reload the page to restore the default dataset.

PYTHON TOOLS AND TESTS
----------------------
Run the Python analytics summary:

    py python\analytics.py

Run the Python tests:

    py -m unittest discover -s python\tests

The Python analytics tool uses monthly records. The browser dashboard has its own daily, monthly, and yearly charts and forecast.

PROJECT CONTENTS
----------------
app.js                 Browser dashboard logic
index.html             Dashboard interface
styles.css             Dashboard styling
guide.html             In-app usage guide
data\                  Default and example CSV datasets
python\                Python analytics, data generation, and workbook tools
excel\                 Excel analytics workbook
sql\                   SQL Server schema and example queries
powerbi\               Power BI measures and setup notes
assets\screenshots\    Add README screenshot images here

FINANCIAL DATA NOTICE
---------------------
The included demo data is for demonstration and testing. Review and verify any real financial data before using results for business decisions. Forecasts are directional estimates and are not financial advice.
