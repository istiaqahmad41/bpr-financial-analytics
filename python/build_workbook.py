"""Create a formatted Excel workbook with a dashboard and monthly detail."""

import csv
from pathlib import Path

from openpyxl import Workbook
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo


ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data" / "financial_data.csv"
OUTPUT = ROOT / "excel" / "Financial_Performance_Analytics.xlsx"
NAVY = "172238"
BLUE = "657CE8"
TEAL = "41B99F"
PALE = "F0F2FF"
WHITE = "FFFFFF"
MUTED = "738096"


def build_workbook():
    with INPUT.open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    workbook = Workbook()
    dashboard = workbook.active
    dashboard.title = "Dashboard"
    detail = workbook.create_sheet("Monthly Data")

    dashboard.sheet_view.showGridLines = False
    dashboard.merge_cells("A1:F1")
    dashboard["A1"] = "FINANCIAL PERFORMANCE & PROFITABILITY"
    dashboard["A1"].font = Font(name="Aptos Display", size=18, bold=True, color=WHITE)
    dashboard["A1"].fill = PatternFill("solid", fgColor=NAVY)
    dashboard["A1"].alignment = Alignment(vertical="center")
    dashboard.row_dimensions[1].height = 38
    dashboard.merge_cells("A2:F2")
    dashboard["A2"] = "Monthly reporting dashboard · values update when the Monthly Data table is edited"
    dashboard["A2"].font = Font(name="Aptos", size=10, color=MUTED, italic=True)

    dashboard["A4"], dashboard["B4"] = "Metric", "All-period value"
    for cell in dashboard[4][:2]:
        cell.fill = PatternFill("solid", fgColor=BLUE)
        cell.font = Font(bold=True, color=WHITE)
    formulas = [
        ("Total revenue", "=SUM('Monthly Data'!B2:B37)"),
        ("Total expenses", "=SUM('Monthly Data'!I2:I37)"),
        ("Net profit", "=SUM('Monthly Data'!J2:J37)"),
        ("Net profit margin", "=IFERROR(B7/B5,0)"),
    ]
    for row_index, (label, formula) in enumerate(formulas, start=5):
        dashboard.cell(row_index, 1, label)
        dashboard.cell(row_index, 2, formula)
        dashboard.cell(row_index, 1).font = Font(bold=True, color=NAVY)
        dashboard.cell(row_index, 2).number_format = "0.0%" if row_index == 8 else '$#,##0;[Red]($#,##0)'
        for column in (1, 2):
            dashboard.cell(row_index, column).fill = PatternFill("solid", fgColor=PALE if row_index % 2 else WHITE)

    dashboard["D4"], dashboard["E4"], dashboard["F4"] = "Expense category", "Total", "Share"
    for cell in dashboard[4][3:6]:
        cell.fill = PatternFill("solid", fgColor=TEAL)
        cell.font = Font(bold=True, color=WHITE)
    categories = [
        ("Cost of goods sold", "C"),
        ("Payroll", "D"),
        ("Rent", "E"),
        ("Marketing", "F"),
        ("Software", "G"),
        ("Travel & other", "H"),
    ]
    for row_index, (label, column) in enumerate(categories, start=5):
        dashboard.cell(row_index, 4, label)
        dashboard.cell(row_index, 5, f"=SUM('Monthly Data'!{column}2:{column}37)")
        dashboard.cell(row_index, 6, f"=IFERROR(E{row_index}/$B$6,0)")
        dashboard.cell(row_index, 5).number_format = '$#,##0;[Red]($#,##0)'
        dashboard.cell(row_index, 6).number_format = "0.0%"

    detail_headers = [
        "Month", "Revenue", "COGS", "Payroll", "Rent", "Marketing", "Software", "Travel & other",
        "Total expenses", "Net profit", "Net profit margin",
    ]
    detail.append(detail_headers)
    for row_index, record in enumerate(rows, start=2):
        detail.append([
            record["date"],
            *[float(record[key]) for key in ("revenue", "cogs", "payroll", "rent", "marketing", "software", "other_expenses")],
            f"=SUM(C{row_index}:H{row_index})",
            f"=B{row_index}-I{row_index}",
            f"=IFERROR(J{row_index}/B{row_index},0)",
        ])
        for column in range(2, 11):
            detail.cell(row_index, column).number_format = '$#,##0.00;[Red]($#,##0.00)'
        detail.cell(row_index, 11).number_format = "0.0%"

    last_row = len(rows) + 1
    table = Table(displayName="MonthlyFinancials", ref=f"A1:K{last_row}")
    table.tableStyleInfo = TableStyleInfo(name="TableStyleMedium2", showFirstColumn=False, showLastColumn=False, showRowStripes=True, showColumnStripes=False)
    detail.add_table(table)
    detail.freeze_panes = "B2"
    detail.auto_filter.ref = f"A1:K{last_row}"
    detail.sheet_view.showGridLines = False

    revenue_chart = LineChart()
    revenue_chart.title = "Monthly Revenue & Net Profit"
    revenue_chart.style = 13
    revenue_chart.y_axis.title = "USD"
    revenue_chart.x_axis.title = "Month"
    revenue_chart.height = 8
    revenue_chart.width = 16
    revenue_data = Reference(detail, min_col=2, max_col=2, min_row=1, max_row=last_row)
    profit_data = Reference(detail, min_col=10, max_col=10, min_row=1, max_row=last_row)
    categories_ref = Reference(detail, min_col=1, min_row=2, max_row=last_row)
    revenue_chart.add_data(revenue_data, titles_from_data=True)
    revenue_chart.add_data(profit_data, titles_from_data=True)
    revenue_chart.set_categories(categories_ref)
    revenue_chart.series[0].graphicalProperties.line.solidFill = BLUE
    revenue_chart.series[1].graphicalProperties.line.solidFill = TEAL
    dashboard.add_chart(revenue_chart, "A11")

    expense_chart = BarChart()
    expense_chart.type = "bar"
    expense_chart.style = 10
    expense_chart.title = "Expenses by Category"
    expense_chart.height = 8
    expense_chart.width = 12
    expense_chart.add_data(Reference(dashboard, min_col=5, min_row=4, max_row=10), titles_from_data=True)
    expense_chart.set_categories(Reference(dashboard, min_col=4, min_row=5, max_row=10))
    expense_chart.legend = None
    dashboard.add_chart(expense_chart, "D11")

    for column, width in {"A": 27, "B": 20, "C": 16, "D": 24, "E": 17, "F": 12}.items():
        dashboard.column_dimensions[column].width = width
    for index, width in enumerate([14, 17, 15, 15, 13, 16, 13, 17, 18, 17, 19], start=1):
        detail.column_dimensions[get_column_letter(index)].width = width
    for sheet in (dashboard, detail):
        sheet.sheet_properties.pageSetUpPr.fitToPage = True
        sheet.page_setup.fitToWidth = 1
        sheet.page_setup.fitToHeight = 0
    workbook.calculation.fullCalcOnLoad = True
    workbook.calculation.forceFullCalc = True
    workbook.calculation.calcMode = "auto"
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(OUTPUT)
    print(f"Created {OUTPUT}")


if __name__ == "__main__":
    build_workbook()
