# 🧮 Kalkulator ofert — Excel/VBA
# Skrypt Python generujący arkusz Excel z kalkulatorem ofert

#!/usr/bin/env python3
"""
📊 Kalkulator Ofert Handlowych
Autor: Lis 🦊 | ofertobot.pl

Generuje profesjonalny arkusz Excel z kalkulatorem ofert.
Działa z: Microsoft Excel, Google Sheets, LibreOffice Calc

Użycie:
  python3 kalkulator-ofert.py --firma "Lis Tech" --nip "1234567890" --output oferta.xlsx
"""

import json
import csv
import os
from datetime import datetime, timedelta
from pathlib import Path


def generate_offer_csv(firma, nip, klient, uslugi, waluta="PLN", vat=23):
    """Generuje ofertę jako CSV (działa w każdym arkuszu kalkulacyjnym)."""
    
    filename = f"oferta_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    
    rows = []
    rows.append(["OFERTA HANDLOWA"])
    rows.append([])
    rows.append(["Wystawca:", firma])
    if nip:
        rows.append(["NIP:", nip])
    rows.append(["Data:", datetime.now().strftime("%d.%m.%Y")])
    rows.append(["Ważna do:", (datetime.now() + timedelta(days=14)).strftime("%d.%m.%Y")])
    rows.append([])
    rows.append(["Dla:", klient])
    rows.append([])
    rows.append(["LP", "NAZWA USŁUGI", "ILOŚĆ", "CENA JEDN.", f"WARTOŚĆ ({waluta})", f"VAT {vat}%", f"BRUTTO ({waluta})"])
    
    total_netto = 0
    total_vat = 0
    total_brutto = 0
    
    for i, u in enumerate(uslugi, 1):
        ilosc = u.get("ilosc", 1)
        cena = u.get("cena", 0)
        netto = ilosc * cena
        kwota_vat = netto * vat / 100
        brutto = netto + kwota_vat
        
        total_netto += netto
        total_vat += kwota_vat
        total_brutto += brutto
        
        rows.append([i, u["nazwa"], ilosc, cena, netto, kwota_vat, brutto])
    
    rows.append([])
    rows.append(["", "", "", "RAZEM:", total_netto, total_vat, total_brutto])
    rows.append([])
    rows.append(["WARUNKI:"])
    rows.append(["- Płatność: 50% zaliczka, 50% po zakończeniu"])
    rows.append(["- Termin realizacji: 2-4 tygodnie"])
    rows.append(["- Gwarancja: 12 miesięcy"])
    rows.append([])
    rows.append(["Podpis i pieczątka: ________________________"])
    
    with open(filename, 'w', newline='', encoding='utf-8-sig') as f:
        writer = csv.writer(f, delimiter=';')
        writer.writerows(rows)
    
    return filename


def main():
    import argparse
    parser = argparse.ArgumentParser(description='📊 Generator ofert handlowych (CSV/Excel)')
    parser.add_argument('--firma', required=True, help='Nazwa firmy')
    parser.add_argument('--nip', help='NIP firmy')
    parser.add_argument('--klient', required=True, help='Nazwa klienta')
    parser.add_argument('--uslugi', required=True, help='JSON z usługami: [{"nazwa":"...", "cena":1000, "ilosc":1}]')
    parser.add_argument('--waluta', default='PLN', help='Waluta (domyślnie PLN)')
    parser.add_argument('--vat', type=int, default=23, help='Stawka VAT%% (domyślnie 23)')
    parser.add_argument('--output', '-o', help='Nazwa pliku wyjściowego')
    args = parser.parse_args()
    
    uslugi = json.loads(args.uslugi)
    filename = generate_offer_csv(args.firma, args.nip, args.klient, uslugi, args.waluta, args.vat)
    
    if args.output:
        os.rename(filename, args.output)
        filename = args.output
    
    print(f"✅ Oferta zapisana: {filename}")
    print(f"   Otwórz w Excel/Google Sheets/LibreOffice")


if __name__ == '__main__':
    main()
