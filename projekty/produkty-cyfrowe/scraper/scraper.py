#!/usr/bin/env python3
"""
🔍 Web Scraper — zbieraj dane ze stron automatycznie
Autor: Lis 🦊 | ofertobot.pl
Licencja: Komercyjna (kupiony produkt)

Użycie:
  python3 scraper.py <URL> [--output results.json] [--selector CSS_SELECTOR]
  
Przykłady:
  python3 scraper.py https://example.com
  python3 scraper.py https://sklep.pl/products --selector ".product-item"
  python3 scraper.py https://news.pl --output artykuly.json --selector "article h2"
"""

import sys
import json
import re
import urllib.request
import urllib.error
from html.parser import HTMLParser
from datetime import datetime
from pathlib import Path


class SimpleScraper(HTMLParser):
    """Lekki scraper HTML — bez zewnętrznych zależności."""
    
    def __init__(self, selector=None):
        super().__init__()
        self.results = []
        self.current = {}
        self.capture = False
        self.depth = 0
        self.selector = selector
        self.tag_stack = []
        self.text_buffer = ""
        
    def handle_starttag(self, tag, attrs):
        attrs_dict = dict(attrs)
        self.tag_stack.append((tag, attrs_dict))
        
        # Match by tag name or class
        if self.selector:
            if self._matches_selector(tag, attrs_dict):
                self.capture = True
                self.current = {"tag": tag, "attrs": attrs_dict, "text": ""}
                self.text_buffer = ""
        elif tag in ('h1', 'h2', 'h3', 'h4', 'p', 'a', 'li', 'title'):
            self.capture = True
            self.current = {"tag": tag, "attrs": attrs_dict, "text": ""}
            self.text_buffer = ""
    
    def handle_endtag(self, tag):
        if self.tag_stack:
            self.tag_stack.pop()
        
        if self.capture and self.current.get("tag") == tag:
            self.current["text"] = self.text_buffer.strip()
            if self.current["text"]:
                self.results.append(self.current)
            self.capture = False
            self.current = {}
            self.text_buffer = ""
    
    def handle_data(self, data):
        if self.capture:
            self.text_buffer += data
    
    def _matches_selector(self, tag, attrs):
        if not self.selector:
            return False
        # Simple CSS selector matching
        parts = self.selector.split('.')
        target_tag = parts[0] if parts[0] else None
        target_class = parts[1] if len(parts) > 1 else None
        
        if target_tag and tag != target_tag:
            return False
        if target_class:
            classes = attrs.get('class', '').split()
            if target_class not in classes:
                return False
        return True


def fetch_url(url, timeout=10):
    """Pobierz zawartość strony."""
    req = urllib.request.Request(url, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; ScraperBot/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'pl,en;q=0.5'
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode('utf-8', errors='replace')


def extract_links(html, base_url):
    """Wyciągnij wszystkie linki ze strony."""
    links = re.findall(r'href=["\']([^"\']+)["\']', html)
    results = []
    for link in links:
        if link.startswith('http'):
            results.append(link)
        elif link.startswith('/'):
            from urllib.parse import urlparse
            parsed = urlparse(base_url)
            results.append(f"{parsed.scheme}://{parsed.netloc}{link}")
    return list(set(results))


def extract_emails(html):
    """Wyciągnij adresy email ze strony."""
    return list(set(re.findall(r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', html)))


def extract_phones(html):
    """Wyciągnij numery telefonów (polskie formaty)."""
    patterns = [
        r'\+48\s?\d{3}\s?\d{3}\s?\d{3}',
        r'\d{3}[\s-]?\d{3}[\s-]?\d{3}',
        r'\(\d{2}\)\s?\d{3}[\s-]?\d{2}[\s-]?\d{2}'
    ]
    phones = []
    for p in patterns:
        phones.extend(re.findall(p, html))
    return list(set(phones))


def scrape(url, selector=None, extract_all=True):
    """Główna funkcja scrapowania."""
    print(f"🦊 Scraping: {url}")
    
    html = fetch_url(url)
    print(f"   Pobrano {len(html)} znaków")
    
    result = {
        "url": url,
        "scraped_at": datetime.now().isoformat(),
        "html_length": len(html)
    }
    
    # Parse content
    scraper = SimpleScraper(selector)
    scraper.feed(html)
    result["elements"] = scraper.results
    print(f"   Znaleziono {len(scraper.results)} elementów")
    
    if extract_all:
        result["links"] = extract_links(html, url)
        result["emails"] = extract_emails(html)
        result["phones"] = extract_phones(html)
        print(f"   Linki: {len(result['links'])}, Email: {len(result['emails'])}, Tel: {len(result['phones'])}")
    
    return result


def main():
    import argparse
    parser = argparse.ArgumentParser(description='🦊 Web Scraper — zbieraj dane ze stron')
    parser.add_argument('url', help='URL do scrapowania')
    parser.add_argument('--output', '-o', default='results.json', help='Plik wyjściowy (domyślnie results.json)')
    parser.add_argument('--selector', '-s', help='Selektor CSS (np. ".product-item", "article h2")')
    parser.add_argument('--no-extract', action='store_true', help='Nie wyciągaj emaili/telefonów/linków')
    args = parser.parse_args()
    
    try:
        result = scrape(args.url, args.selector, not args.no_extract)
        
        output_path = Path(args.output)
        output_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
        print(f"\n✅ Zapisano do: {output_path}")
        print(f"   Elementów: {len(result['elements'])}")
        if 'links' in result:
            print(f"   Linków: {len(result['links'])}")
        if 'emails' in result:
            print(f"   Emaili: {len(result['emails'])}")
            
    except Exception as e:
        print(f"❌ Błąd: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
