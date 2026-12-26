import { BUSINESS } from "../../business";
import { dotted, drawSheet } from "../sheet";

export const generateWorkOrder = data => drawSheet(data, {
  title: "TAX INVOICE",
  phone: String(data.fromPhone || "").split(",")[0].trim(),
  customerRows: data.customerGstn ? [["GSTIN No: ", data.customerGstn, "bold"]] : [],
  rightRows: [
    ["Work Order No", data.workOrderNo], ["WO Date", dotted(data.woDate)],
    ["Supplier Name", BUSINESS.displayName], ["Supplier code", BUSINESS.supplierCode],
    ["Invoice No", data.invoiceNo], ["Invoice Date", dotted(data.date)],
    ["Vendor GSTIN:", data.fromGstn, "bold"], ["PAN No.", String(data.fromGstn || "").slice(2, 12), "bold"],
  ],
  useLineNo: true,
  // Empty space for the digital signature
  footerHeight: 38.8,
  drawFooter: ({ write, y, X }) => write("Authorized Stamp & Signature", X.no + 0.9, y + 37.8, { size: 11.9 }),
});
