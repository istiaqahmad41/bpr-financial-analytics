-- Monthly trend, margins, and year-over-year comparison.
SELECT
    MonthStart,
    Revenue,
    TotalExpenses,
    GrossProfit,
    NetProfit,
    NetProfitMargin,
    LAG(Revenue, 12) OVER (ORDER BY MonthStart) AS RevenueSameMonthPriorYear,
    (Revenue - LAG(Revenue, 12) OVER (ORDER BY MonthStart))
        / NULLIF(LAG(Revenue, 12) OVER (ORDER BY MonthStart), 0) AS RevenueYoYGrowth
FROM dbo.vw_MonthlyFinancialPerformance
ORDER BY MonthStart;
GO

-- Expense mix for the selected reporting window.
DECLARE @StartDate date = '2025-01-01';
DECLARE @EndDate date = '2025-12-31';

WITH ExpenseRows AS (
    SELECT MonthStart, Category, Amount
    FROM dbo.MonthlyFinancials
    CROSS APPLY (VALUES
        ('Cost of goods sold', CostOfGoodsSold),
        ('Payroll', Payroll),
        ('Rent', Rent),
        ('Marketing', Marketing),
        ('Software', Software),
        ('Travel & other', OtherExpenses)
    ) expenses(Category, Amount)
    WHERE MonthStart >= @StartDate AND MonthStart <= @EndDate
)
SELECT
    Category,
    SUM(Amount) AS TotalAmount,
    SUM(Amount) / NULLIF(SUM(SUM(Amount)) OVER (), 0) AS ShareOfExpenses
FROM ExpenseRows
GROUP BY Category
ORDER BY TotalAmount DESC;
GO

-- Period-level profitability summary. Change the date boundaries as needed.
SELECT
    SUM(Revenue) AS Revenue,
    SUM(TotalExpenses) AS TotalExpenses,
    SUM(NetProfit) AS NetProfit,
    SUM(NetProfit) / NULLIF(SUM(Revenue), 0) AS NetProfitMargin
FROM dbo.vw_MonthlyFinancialPerformance
WHERE MonthStart >= '2025-01-01' AND MonthStart < '2026-01-01';
GO
