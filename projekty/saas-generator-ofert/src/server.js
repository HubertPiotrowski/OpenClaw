const express = require('express');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { generateProposal } = require('./generator');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// API: Generate proposal
app.post('/api/generate', async (req, res) => {
  try {
    const data = {
      companyName: req.body.companyName,
      companyNip: req.body.companyNip,
      companyAddress: req.body.companyAddress,
      clientName: req.body.clientName,
      clientAddress: req.body.clientAddress,
      projectName: req.body.projectName,
      projectDescription: req.body.projectDescription,
      totalPrice: req.body.totalPrice || 'Do ustalenia',
      currency: req.body.currency || 'PLN',
      validityDays: parseInt(req.body.validityDays) || 14,
      paymentTerms: req.body.paymentTerms || '50% zaliczka, 50% po zakończeniu'
    };

    if (!data.companyName || !data.clientName || !data.projectName) {
      return res.status(400).json({ error: 'Wymagane pola: companyName, clientName, projectName' });
    }

    const proposal = await generateProposal(data);
    res.json({ success: true, proposal });
  } catch (err) {
    console.error('Generation error:', err);
    res.status(500).json({ error: 'Błąd generowania oferty' });
  }
});

// API: Generate PDF
app.post('/api/generate-pdf', async (req, res) => {
  try {
    const proposal = req.body.proposal || (await generateProposal(req.body));
    const data = req.body;

    const doc = new PDFDocument({ 
      size: 'A4', 
      margin: 0,
      info: { Title: proposal.title || data.projectName, Author: data.companyName }
    });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="oferta-${(data.projectName || 'projekt').toLowerCase().replace(/\s+/g, '-')}.pdf"`);
    doc.pipe(res);

    const W = 595.28; // A4 width
    const H = 841.89; // A4 height
    const M = 50; // margin
    const ACCENT = '#6c5ce7';
    const DARK = '#1a1a2e';
    const GRAY = '#666666';
    const LIGHT_BG = '#f8f8ff';

    // === HEADER BAR ===
    doc.rect(0, 0, W, 80).fill(ACCENT);
    doc.fontSize(28).font('Helvetica-Bold').fill('#ffffff').text('OFERTA', M, 28);
    doc.fontSize(10).font('Helvetica').fill('#ffffffcc');
    const dateStr = new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.text(`${dateStr}`, M, 58);
    
    const validDate = new Date(Date.now() + (data.validityDays || 14) * 86400000);
    const validStr = validDate.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
    doc.text(`Ważna do: ${validStr}`, W - M - 150, 58, { width: 150, align: 'right' });

    let y = 105;

    // === PARTIES ===
    doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('OD', M, y);
    doc.fontSize(11).font('Helvetica-Bold').fill(DARK).text(proposal.from || data.companyName, M, y + 12);
    if (data.companyNip) doc.fontSize(9).font('Helvetica').fill(GRAY).text(`NIP: ${data.companyNip}`, M, y + 27);
    if (data.companyAddress) doc.fontSize(9).font('Helvetica').fill(GRAY).text(data.companyAddress, M, y + 39);

    const midX = W / 2 + 20;
    doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('DLA', midX, y);
    doc.fontSize(11).font('Helvetica-Bold').fill(DARK).text(proposal.to || data.clientName, midX, y + 12);
    if (data.clientAddress) doc.fontSize(9).font('Helvetica').fill(GRAY).text(data.clientAddress, midX, y + 27);

    y += 75;

    // === DIVIDER ===
    doc.moveTo(M, y).lineTo(W - M, y).lineWidth(1).stroke('#e0e0e0');
    y += 20;

    // === TITLE & DESCRIPTION ===
    doc.fontSize(18).font('Helvetica-Bold').fill(DARK).text(proposal.title || data.projectName, M, y, { width: W - 2 * M });
    y = doc.y + 12;
    
    if (proposal.description) {
      doc.fontSize(10).font('Helvetica').fill(GRAY).text(proposal.description, M, y, { width: W - 2 * M, lineGap: 3 });
      y = doc.y + 20;
    }

    // === SCOPE ===
    if (proposal.scope && proposal.scope.length) {
      // Check if we need a new page
      if (y > H - 350) { doc.addPage(); y = M; }
      
      doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('ZAKRES PRAC', M, y);
      y += 16;
      
      proposal.scope.forEach((item, i) => {
        if (y > H - 100) { doc.addPage(); y = M; }
        doc.circle(M + 4, y + 5, 3).fill(ACCENT);
        doc.fontSize(10).font('Helvetica').fill(DARK).text(item, M + 16, y, { width: W - 2 * M - 16 });
        y = doc.y + 8;
      });
      y += 10;
    }

    // === TIMELINE ===
    if (proposal.timeline) {
      if (y > H - 200) { doc.addPage(); y = M; }
      doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('HARMONOGRAM', M, y);
      y += 16;
      doc.fontSize(10).font('Helvetica').fill(DARK).text(proposal.timeline, M, y, { width: W - 2 * M, lineGap: 3 });
      y = doc.y + 16;
    }

    // === PRICE BOX ===
    if (y > H - 180) { doc.addPage(); y = M; }
    const boxY = y;
    const boxH = 70;
    doc.roundedRect(M, boxY, W - 2 * M, boxH, 8).fill(LIGHT_BG);
    doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('WARTOŚĆ INWESTYCJI', M + 20, boxY + 14);
    
    const priceText = data.totalPrice || 'Do ustalenia';
    const priceSuffix = priceText !== 'Do ustalenia' ? ` ${data.currency || 'PLN'}` : '';
    doc.fontSize(24).font('Helvetica-Bold').fill(ACCENT).text(priceText + priceSuffix, M + 20, boxY + 28);
    
    if (data.paymentTerms) {
      doc.fontSize(9).font('Helvetica').fill(GRAY).text(data.paymentTerms, M + 20, boxY + 52);
    }
    y = boxY + boxH + 16;

    // === BENEFITS ===
    if (proposal.benefits && proposal.benefits.length) {
      if (y > H - 200) { doc.addPage(); y = M; }
      doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('DLACZEGO WARTO', M, y);
      y += 16;
      proposal.benefits.forEach(b => {
        if (y > H - 80) { doc.addPage(); y = M; }
        doc.fontSize(10).font('Helvetica').fill(DARK).text(`✓ ${b}`, M, y, { width: W - 2 * M });
        y = doc.y + 6;
      });
      y += 10;
    }

    // === TERMS ===
    if (proposal.terms && proposal.terms.length) {
      if (y > H - 160) { doc.addPage(); y = M; }
      doc.fontSize(7).font('Helvetica-Bold').fill(ACCENT).text('WARUNKI', M, y);
      y += 16;
      proposal.terms.forEach(t => {
        if (y > H - 80) { doc.addPage(); y = M; }
        doc.fontSize(9).font('Helvetica').fill(GRAY).text(`• ${t}`, M, y, { width: W - 2 * M });
        y = doc.y + 5;
      });
      y += 16;
    }

    // === SIGNATURES ===
    if (y > H - 100) { doc.addPage(); y = M; }
    const sigY = Math.max(y, H - 100);
    doc.moveTo(M, sigY).lineTo(W - M, sigY).lineWidth(0.5).stroke('#ccc');
    
    const colW = (W - 2 * M - 40) / 2;
    doc.fontSize(8).font('Helvetica').fill(GRAY).text('Podpis oferującego', M, sigY + 8, { width: colW });
    doc.text('Podpis i pieczątka klienta', M + colW + 40, sigY + 8, { width: colW });

    // === FOOTER ===
    doc.fontSize(7).font('Helvetica').fill('#aaa').text(
      `${data.companyName || ''} • ${dateStr}`,
      M, H - 30, { width: W - 2 * M, align: 'center' }
    );

    doc.end();
  } catch (err) {
    console.error('PDF error:', err);
    res.status(500).json({ error: 'Błąd generowania PDF' });
  }
});

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🦊 Generator Ofert running on port ${PORT}`);
});
