-- SQL Server starter schema for the monthly financial reporting dataset.
CREATE TABLE dbo.MonthlyFinancials (
    MonthStart date NOT NULL,
    Revenue decimal(18, 2) NOT NULL,
    CostOfGoodsSold decimal(18, 2) NOT NULL,
    Payroll decimal(18, 2) NOT NULL,
    Rent decimal(18, 2) NOT NULL,
    Marketing decimal(18, 2) NOT NULL,
    Software decimal(18, 2) NOT NULL,
    OtherExpenses decimal(18, 2) NOT NULL,
    CONSTRAINT PK_MonthlyFinancials PRIMARY KEY (MonthStart),
    CONSTRAINT CK_MonthlyFinancials_Nonnegative CHECK (
        Revenue >= 0 AND CostOfGoodsSold >= 0 AND Payroll >= 0 AND Rent >= 0
        AND Marketing >= 0 AND Software >= 0 AND OtherExpenses >= 0
    )
);
GO

CREATE OR ALTER VIEW dbo.vw_MonthlyFinancialPerformance AS
SELECT
    MonthStart,
    Revenue,
    CostOfGoodsSold,
    Payroll,
    Rent,
    Marketing,
    Software,
    OtherExpenses,
    CostOfGoodsSold + Payroll + Rent + Marketing + Software + OtherExpenses AS TotalExpenses,
    Revenue - CostOfGoodsSold AS GrossProfit,
    Revenue - (CostOfGoodsSold + Payroll + Rent + Marketing + Software + OtherExpenses) AS NetProfit,
    CAST(
        (Revenue - (CostOfGoodsSold + Payroll + Rent + Marketing + Software + OtherExpenses))
        / NULLIF(Revenue, 0) AS decimal(9, 4)
    ) AS NetProfitMargin
FROM dbo.MonthlyFinancials;
GO
