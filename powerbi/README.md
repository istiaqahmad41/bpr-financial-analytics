# Power BI setup

Use the SQL Server table `dbo.MonthlyFinancials` or the project CSV as the source, then add a calendar table with a relationship from `Date[Date]` to `MonthlyFinancials[MonthStart]`.

Create and mark the calendar table as a date table. A basic calculated table is:

```DAX
Date =
ADDCOLUMNS (
    CALENDAR (
        MIN ( MonthlyFinancials[MonthStart] ),
        MAX ( MonthlyFinancials[MonthStart] )
    ),
    "Year", YEAR ( [Date] ),
    "Month Number", MONTH ( [Date] ),
    "YearMonth", FORMAT ( [Date], "YYYY-MM" ),
    "YearMonthSort", YEAR ( [Date] ) * 100 + MONTH ( [Date] )
)
```

Sort `Date[YearMonth]` by `Date[YearMonthSort]`. Add the measures in `financial_measures.dax` individually through **Modeling → New measure**.
