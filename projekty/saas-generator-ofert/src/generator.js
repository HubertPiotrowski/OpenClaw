const https = require('https');

async function generateProposal(data) {
  const prompt = `Jesteś ekspertem od pisania profesjonalnych ofert handlowych dla polskich firm. Wygeneruj ofertę w formacie JSON.

DANE:
- Firma: ${data.companyName} ${data.companyNip ? `(NIP: ${data.companyNip})` : ''}
- Adres: ${data.companyAddress || 'Nie podano'}
- Klient: ${data.clientName}
- Adres klienta: ${data.clientAddress || 'Nie podano'}
- Projekt: ${data.projectName}
- Opis: ${data.projectDescription || 'Brak szczegółowego opisu'}
- Cena: ${data.totalPrice} ${data.currency}
- Płatność: ${data.paymentTerms}

Zwróć JSON:
{
  "from": "pełna nazwa firmy z adresem",
  "to": "pełna nazwa klienta z adresem",
  "title": "chwytliwy tytuł oferty",
  "description": "2-3 zdania dlaczego warto — korzyści dla klienta, nie cechy",
  "scope": ["5-7 konkretnych elementów zakresu prac — nie ogólniki, ale konkretne deliverables"],
  "timeline": "realistyczny harmonogram z fazami i terminami",
  "terms": ["3-4 konkretne warunki współpracy"],
  "benefits": ["3-4 unikalne korzyści dla klienta — co zyskuje wybierając nas"]
}

WAŻNE:
- Pisz z perspektywy korzyści klienta (WIIFM - What's In It For Me)
- Używaj konkretnych liczb i terminów zamiast ogólników
- Brzmij profesjonalnie ale nie korpo
- Polskie znaki`;

  try {
    const result = await callAI(prompt);
    return JSON.parse(result);
  } catch (err) {
    console.warn('AI failed, using enhanced template:', err.message);
    return generateEnhancedTemplate(data);
  }
}

async function callAI(prompt) {
  const apiUrl = process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions';
  const apiKey = process.env.AI_API_KEY;

  if (!apiKey) throw new Error('No AI_API_KEY');

  return new Promise((resolve, reject) => {
    const url = new URL(apiUrl);
    const postData = JSON.stringify({
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 2000
    });

    const req = https.request({
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(postData)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.message?.content || '';
          const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, content];
          resolve(jsonMatch[1].trim());
        } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

function generateEnhancedTemplate(data) {
  const projectName = data.projectName || 'Projekt';
  const clientName = data.clientName || 'Klient';
  
  return {
    from: data.companyName + (data.companyAddress ? `, ${data.companyAddress}` : ''),
    to: clientName + (data.clientAddress ? `, ${data.clientAddress}` : ''),
    title: projectName,
    description: `Przedstawiamy ofertę realizacji projektu "${projectName}" — rozwiązania dostosowanego do potrzeb ${clientName}. Nasze podejście łączy sprawdzone metodologie z nowoczesnymi technologiami, co gwarantuje terminową realizację i najwyższą jakość.`,
    scope: [
      'Analiza wymagań i warsztat kickoff z zespołem',
      'Projektowanie architektury rozwiązania',
      'Implementacja kluczowych funkcjonalności',
      'Testy jednostkowe i integracyjne',
      'Wdrożenie na środowisko produkcyjne',
      'Szkolenie zespołu i dokumentacja techniczna',
      'Wsparcie powdrożeniowe (30 dni)'
    ],
    timeline: `Realizacja podzielona na 4 fazy:\n• Faza 1 (tydzień 1-2): Analiza i projekt\n• Faza 2 (tydzień 3-6): Implementacja\n• Faza 3 (tydzień 7-8): Testy i wdrożenie\n• Faza 4 (tydzień 9-10): Optymalizacja i przekazanie`,
    terms: [
      `Płatność: ${data.paymentTerms || '50% zaliczka, 50% po zakończeniu'}`,
      'Gwarancja jakości: 12 miesięcy na wykonane prace',
      'Zmiany zakresu: wyceniane indywidualnie przed realizacją',
      'Poufność: NDA na życzenie klienta'
    ],
    benefits: [
      'Szybsze osiągnięcie celów biznesowych dzięki automatyzacji',
      'Redukcja kosztów operacyjnych o 30-50%',
      'Pełna transparentność — cotygodniowe raporty z postępów',
      'Elastyczność — dostosowujemy się do zmieniających się potrzeb'
    ]
  };
}

module.exports = { generateProposal };
