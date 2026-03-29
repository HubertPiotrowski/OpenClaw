const https = require('https');

/**
 * Generate a professional proposal using AI
 * Uses OpenAI-compatible API (works with Claude, OpenAI, etc.)
 */
async function generateProposal(data) {
  const prompt = `Jesteś ekspertem od pisania profesjonalnych ofert handlowych dla polskich firm. 
Wygeneruj ofertę w formacie JSON.

DANE WEJŚCIOWE:
- Firma: ${data.companyName} ${data.companyNip ? `(NIP: ${data.companyNip})` : ''}
- Adres: ${data.companyAddress || 'Nie podano'}
- Klient: ${data.clientName}
- Adres klienta: ${data.clientAddress || 'Nie podano'}
- Nazwa projektu: ${data.projectName}
- Opis: ${data.projectDescription || 'Brak szczegółowego opisu'}
- Usługi: ${(data.services || []).map(s => `${s.name} (${s.price} ${data.currency})`).join(', ') || 'Do ustalenia'}
- Cena całkowita: ${data.totalPrice} ${data.currency}
- Ważność oferty: ${data.validityDays} dni
- Warunki płatności: ${data.paymentTerms}

Zwróć JSON z polami:
{
  "from": "nazwa firmy z adresem",
  "to": "nazwa klienta z adresem", 
  "title": "tytuł oferty",
  "description": "2-3 zdania opisujące dlaczego warto wybrać tę ofertę",
  "scope": ["lista elementów zakresu prac"],
  "timeline": "szacowany czas realizacji",
  "terms": ["dodatkowe warunki"],
  "benefits": ["korzyści dla klienta"]
}

Pisz profesjonalnie ale przystępnie. Używaj polskich znaków.`;

  // Try to use local AI or fallback to template
  try {
    const result = await callAI(prompt);
    return JSON.parse(result);
  } catch (err) {
    console.warn('AI call failed, using template:', err.message);
    return generateFromTemplate(data);
  }
}

async function callAI(prompt) {
  // Use environment variable for API endpoint
  const apiUrl = process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions';
  const apiKey = process.env.AI_API_KEY;

  if (!apiKey) {
    throw new Error('No AI_API_KEY configured');
  }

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
          // Extract JSON from potential markdown code block
          const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, content];
          resolve(jsonMatch[1].trim());
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

function generateFromTemplate(data) {
  const services = data.services || [];
  const scopeItems = (services || []).map(s => s.name);
  
  return {
    from: `${data.companyName}${data.companyAddress ? ', ' + data.companyAddress : ''}`,
    to: `${data.clientName}${data.clientAddress ? ', ' + data.clientAddress : ''}`,
    title: data.projectName,
    description: `Przedstawiamy ofertę na realizację projektu "${data.projectName}" dla ${data.clientName}. ` +
      `Nasze doświadczenie i podejście gwarantują wysoką jakość realizacji oraz terminowość.`,
    scope: scopeItems.length > 0 ? scopeItems : [
      'Analiza wymagań i konsultacja',
      'Realizacja zgodnie z uzgodnionym zakresem',
      'Testowanie i wdrożenie',
      'Wsparcie po-wdrożeniowe'
    ],
    timeline: 'Szacowany czas realizacji: 2-4 tygodnie od podpisania umowy',
    terms: [
      'Gwarancja na wykonane prace: 12 miesięcy',
      'Wsparcie techniczne w okresie gwarancyjnym',
      'Możliwość rozszerzenia zakresu w trakcie realizacji'
    ],
    benefits: [
      'Profesjonalna realizacja przez doświadczony zespół',
      'Terminowość i transparentna komunikacja',
      'Konkurencyjna cena przy zachowaniu najwyższej jakości'
    ]
  };
}

module.exports = { generateProposal };
