import { jsPDF } from 'jspdf';

export function downloadInvoice(booking, zone) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const { stall, vendor, brand, phone, total, paid, due } = booking;
  const money = (value) => 'PKR ' + Number(value || 0).toLocaleString('en-PK');
  const date = booking.date || new Date().toLocaleDateString('en-GB');
  doc.setFillColor('#172c23');
  doc.rect(0, 0, 210, 50, 'F');
  doc.setTextColor('#f9fbf5');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(25);
  doc.text('Fest Bazaar', 16, 23);
  doc.setTextColor('#d8ef9b');
  doc.setFontSize(12);
  doc.text('Stall booking invoice', 16, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('FB-' + stall + '  /  ' + date, 194, 34, { align: 'right' });
  doc.setTextColor('#172c23');
  doc.setFontSize(10);
  doc.text('BILLED TO', 16, 67);
  doc.text('STALL', 128, 67);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(doc.splitTextToSize(vendor || '-', 95), 16, 76);
  doc.text(stall, 128, 76);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const customer = doc.splitTextToSize([brand, phone].filter(Boolean).join(' / '), 95);
  const venue = doc.splitTextToSize([zone, booking.items].filter(Boolean).join(' / '), 66);
  doc.text(customer, 16, 98);
  doc.text(venue, 128, 98);
  let y = Math.max(120, 105 + Math.max(customer.length, venue.length) * 5);
  for (const [label, amount] of [['Total fee', total], ['Amount paid', paid], ['Amount due', due]]) {
    doc.setFillColor(label === 'Amount due' ? '#d8ef9b' : '#f1f4ed');
    doc.rect(16, y, 178, 13, 'F');
    doc.text(label, 20, y + 8);
    doc.text(money(amount), 190, y + 8, { align: 'right' });
    y += 15;
  }
  doc.text('Thank you for booking with Fest Bazaar.', 16, y + 12);
  doc.save('FestBazaar_Invoice_' + stall.replace(/[^A-Za-z0-9-]/g, '') + '.pdf');
}
