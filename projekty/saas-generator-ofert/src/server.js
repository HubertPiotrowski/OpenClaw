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
    const {
      companyName, companyNip, companyAddress,
      clientName, clientAddress,
      projectName, projectDescription,
      services, totalPrice, currency,
      validityDays, paymentTerms
    } = req.body;

    if (!companyName || !clientName || !projectName) {
      return res.status(400).json({ error: 'Wymagane pola: companyName, clientName, projectName' });
    }

    const proposal = await generateProposal({
      companyName, companyNip, companyAddress,
      clientName, clientAddress,
      projectName, projectDescription,
      services: services || [],
      totalPrice: totalPrice || 'Do ustalenia',
      currency: currency || 'PLN',
      validityDays: validityDays || 14,
      paymentTerms: paymentTerms || '50% zaliczka, 50% po zakończeniu'
    });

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

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="oferta.pdf"');
    doc.pipe(res);

    // Header
    doc.fontSize(24).font('Helvetica-Bold').text('OFERTA', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text(`Data: ${new Date().toLocaleDateString('pl-PL')}`, { align: 'center' });
    doc.moveDown(2);

    // Company info
    doc.fontSize(12).font('Helvetica-Bold').text('OD:');
    doc.font('Helvetica').text(proposal.from || req.body.companyName);
    if (req.body.companyNip) doc.text(`NIP: ${req.body.companyNip}`);
    if (req.body.companyAddress) doc.text(req.body.companyAddress);
    doc.moveDown();

    // Client info
    doc.font('Helvetica-Bold').text('DLA:');
    doc.font('Helvetica').text(proposal.to || req.body.clientName);
    if (req.body.clientAddress) doc.text(req.body.clientAddress);
    doc.moveDown(2);

    // Project title
    doc.fontSize(16).font('Helvetica-Bold').text(proposal.title || req.body.projectName, { align: 'left' });
    doc.moveDown();

    // Description
    doc.fontSize(11).font('Helvetica').text(proposal.description || '', { lineGap: 4 });
    doc.moveDown();

    // Scope
    if (proposal.scope) {
      doc.fontSize(13).font('Helvetica-Bold').text('ZAKRES PRAC:');
      doc.moveDown(0.5);
      doc.fontSize(10).font('Helvetica');
      if (Array.isArray(proposal.scope)) {
        proposal.scope.forEach((item, i) => {
          doc.text(`${i + 1}. ${item}`, { lineGap: 3 });
        });
      } else {
        doc.text(proposal.scope);
      }
      doc.moveDown();
    }

    // Services table
    if (req.body.services && req.body.services.length > 0) {
      doc.fontSize(13).font('Helvetica-Bold').text('SZCZEGÓŁOWA WYCENA:');
      doc.moveDown(0.5);
      doc.fontSize(10).font('Helvetica');
      req.body.services.forEach((s, i) => {
        doc.text(`${i + 1}. ${s.name} — ${s.price} ${req.body.currency || 'PLN'}`);
      });
      doc.moveDown();
      doc.font('Helvetica-Bold').text(`RAZEM: ${req.body.totalPrice || 'Do ustalenia'} ${req.body.currency || 'PLN'}`);
      doc.moveDown();
    }

    // Timeline
    if (proposal.timeline) {
      doc.fontSize(13).font('Helvetica-Bold').text('HARMONOGRAM:');
      doc.moveDown(0.5);
      doc.fontSize(10).font('Helvetica').text(proposal.timeline);
      doc.moveDown();
    }

    // Terms
    doc.fontSize(13).font('Helvetica-Bold').text('WARUNKI:');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica');
    doc.text(`• Oferta ważna ${req.body.validityDays || 14} dni`);
    doc.text(`• Płatność: ${req.body.paymentTerms || '50% zaliczka, 50% po zakończeniu'}`);
    if (proposal.terms) {
      proposal.terms.forEach(t => doc.text(`• ${t}`));
    }
    doc.moveDown(3);

    // Signature
    doc.text('..............................................', { align: 'left' });
    doc.text('Podpis i pieczątka', { align: 'left' });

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
