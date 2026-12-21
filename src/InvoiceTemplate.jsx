import React from 'react';
import './InvoiceTemplate.css';

const InvoiceTemplate = React.forwardRef(({ data }, ref) => {
  const calculateTotalRow = (item) => {
    return Number(item.qty) * Number(item.unitCost) * (1 + Number(item.gstRate)/100);
  };

  const calculateTotalAmount = () => {
    return data.items.reduce((acc, item) => acc + calculateTotalRow(item), 0);
  };

  const totalAmount = calculateTotalAmount().toFixed(2);

  // Pad the items array to have exactly 8 rows so the table stretches nicely
  const minRows = 8;
  const paddedItems = [...data.items];
  while (paddedItems.length < minRows) {
    paddedItems.push(null);
  }

  return (
    <div ref={ref} className="invoice-print-container">
      <div className="invoice-main-border">
        {/* Header */}
        <div className="invoice-header">
          <h1 className="company-title">KRUPA ENTERPRISES</h1>
          <p className="company-addr">
            <span style={{textDecoration: 'underline'}}>3-3-5/56/5/4/1/A, SRINAGAR COLONY, RAMANTHAPUR ,HYD-500013</span>
          </p>
        </div>
        
        <div className="tax-invoice-bar">
          <strong>TAX INVOICE</strong>
        </div>

        <div className="invoice-details-grid">
          <div className="left-details">
            <p>From,</p>
            <p style={{fontWeight: 'bold', fontSize: '15px'}}>Krupa Enterprices (Bluestar limt )</p>
            <p>Phone: {data.fromPhone || "7674902277, 9182874261."}</p>
            <br/>
            <p className="email-addr">{data.fromEmail || "Krupaenterprisess777@gmail.com"}</p>
            <br/>
            <p>GSTN NO: <span className="gstn-highlight">{data.fromGstn || "36MUHPS6665J1ZK"}</span></p>
          </div>
          <div className="right-details">
            <table className="details-table">
              <tbody>
                <tr>
                  <td><strong>Invoice No.</strong></td>
                  <td>{data.invoiceNo}</td>
                </tr>
                <tr>
                  <td><strong>To.Customer :</strong></td>
                  <td>{data.customerName}</td>
                </tr>
                <tr>
                  <td className="align-top"><strong>Address:</strong></td>
                  <td className="align-top address-cell">{data.customerAddress}</td>
                </tr>
                <tr>
                  <td><strong>Mobile No :</strong></td>
                  <td>{data.mobileNo}</td>
                </tr>
                <tr>
                  <td><strong>Date:</strong></td>
                  <td>{data.date}</td>
                </tr>
                <tr>
                  <td><strong>GSTN No.</strong></td>
                  <td>{data.customerGstn}</td>
                </tr>
                <tr className="brand-complaint-row">
                  <td colSpan="2">
                    <strong>Brand complaint number</strong>
                    {data.brandComplaintNo && <div className="brand-complaint-value">{data.brandComplaintNo}</div>}
                  </td>
                </tr>
                <tr>
                  <td><strong>Email :</strong></td>
                  <td>{data.customerEmail}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="invoice-items-table-wrapper">
          <table className="items-table">
            <thead>
              <tr>
                <th style={{width: '6%'}}>Sl no.</th>
                <th style={{width: '42%'}}>Description</th>
                <th style={{width: '6%'}}>QTY</th>
                <th style={{width: '15%'}}>Unit cost</th>
                <th style={{width: '12%'}}>CGST/SGST</th>
                <th style={{width: '19%'}}>Total Amout</th>
              </tr>
            </thead>
            <tbody>
              {paddedItems.map((item, index) => {
                if (item) {
                  const total = calculateTotalRow(item);
                  return (
                    <tr key={index}>
                      <td className="text-center border-right-only">{index + 1}</td>
                      <td className="border-right-only">{item.description}</td>
                      <td className="text-center border-right-only">{item.qty}</td>
                      <td className="border-right-only" style={{position: 'relative'}}>
                        <span style={{position: 'absolute', left: 4}}>₹</span>
                        <span className="float-right">{Number(item.unitCost).toFixed(2)}</span>
                      </td>
                      <td className="text-center border-right-only">{Number(item.gstRate).toFixed(2)}%</td>
                      <td className="border-right-only" style={{position: 'relative'}}>
                        <span style={{position: 'absolute', left: 4}}>₹</span>
                        <span className="float-right">{total.toFixed(2)}</span>
                      </td>
                    </tr>
                  );
                } else {
                  return (
                    <tr key={`empty-${index}`}>
                      <td className="border-right-only">&nbsp;</td>
                      <td className="border-right-only"></td>
                      <td className="border-right-only"></td>
                      <td className="border-right-only"></td>
                      <td className="border-right-only"></td>
                      <td className="border-right-only"></td>
                    </tr>
                  );
                }
              })}
            </tbody>
          </table>
        </div>

        <div className="total-amount-row">
          <div className="total-label text-center">Total Amount (INR)</div>
          <div className="total-value text-right"><b>₹{totalAmount}</b></div>
        </div>

        <div className="footer-details">
          <div className="bank-details">
            <p>Bank Account No &nbsp;&nbsp;: {data.acNo || "770305500037"}</p>
            <p>IFSC NO &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {data.ifsc || "ICIC0007703"}</p>
            <p>Bank Holder name &nbsp;: {data.bankHolder || "Krupa Enterprises"}</p>
          </div>
          <div className="signature">
            <p><b>For Krupa Enterprises Authorized Stamp & Signature</b></p>
          </div>
        </div>
      </div>
    </div>
  );
});

export default InvoiceTemplate;
