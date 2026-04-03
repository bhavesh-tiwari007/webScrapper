"""
Visual Web Scraping Tool - FastAPI Backend
Uses Playwright for dynamic JS rendering and BeautifulSoup4 for parsing
"""

import asyncio
import io
import json
import random
import zipfile
import re
import traceback
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, HttpUrl
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

app = FastAPI(
    title="Visual Web Scraping Tool",
    description="A powerful visual web scraping tool with Playwright and BeautifulSoup4",
    version="1.0.0"
)

# CORS middleware for frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Pydantic Models
class URLRequest(BaseModel):
    url: HttpUrl


class SearchScrapeRequest(BaseModel):
    platform: str  # "flipkart" or "amazon"
    query: str
    scroll_count: int = 3  # Number of times to scroll for lazy loading
    page_count: int = 1  # Number of pages to scrape (1-10)


class ImageDownloadRequest(BaseModel):
    image_urls: list[str]


# Helper Functions
def extract_elements(soup: BeautifulSoup, base_url: str) -> dict:
    """Extract hierarchical HTML elements from the page"""
    elements = {
        "headings": [],
        "links": [],
        "images": [],
        "divs": 0,
        "spans": 0,
        "paragraphs": [],
        "buttons": [],
        "inputs": [],
        "forms": [],
    }
    
    # Extract headings (h1-h6)
    for level in range(1, 7):
        for h in soup.find_all(f"h{level}"):
            text = h.get_text(strip=True)
            if text:
                elements["headings"].append({
                    "level": level,
                    "text": text[:100],
                    "tag": f"h{level}"
                })
    
    # Extract links
    for a in soup.find_all("a", href=True):
        text = a.get_text(strip=True)
        href = a.get("href", "")
        if href and not href.startswith(("#", "javascript:")):
            full_url = urljoin(base_url, href)
            elements["links"].append({
                "text": text[:80] if text else "[No Text]",
                "href": full_url,
                "tag": "a"
            })
    
    # Extract images
    for img in soup.find_all("img"):
        src = img.get("src") or img.get("data-src") or img.get("data-lazy-src")
        alt = img.get("alt", "")
        if src:
            full_src = urljoin(base_url, src)
            elements["images"].append({
                "src": full_src,
                "alt": alt[:80] if alt else "[No Alt]",
                "tag": "img"
            })
    
    # Count structural elements
    elements["divs"] = len(soup.find_all("div"))
    elements["spans"] = len(soup.find_all("span"))
    
    # Extract paragraphs
    for p in soup.find_all("p"):
        text = p.get_text(strip=True)
        if text:
            elements["paragraphs"].append({
                "text": text[:150],
                "tag": "p"
            })
    
    # Extract buttons
    for btn in soup.find_all(["button", "input"]):
        if btn.name == "button" or btn.get("type") in ["button", "submit"]:
            text = btn.get_text(strip=True) or btn.get("value", "")
            if text:
                elements["buttons"].append({
                    "text": text[:50],
                    "tag": btn.name
                })
    
    # Extract form inputs
    for inp in soup.find_all("input"):
        inp_type = inp.get("type", "text")
        name = inp.get("name", "")
        placeholder = inp.get("placeholder", "")
        if name or placeholder:
            elements["inputs"].append({
                "type": inp_type,
                "name": name,
                "placeholder": placeholder,
                "tag": "input"
            })
    
    # Extract forms
    for form in soup.find_all("form"):
        action = form.get("action", "")
        method = form.get("method", "get")
        elements["forms"].append({
            "action": urljoin(base_url, action) if action else "",
            "method": method.upper(),
            "tag": "form"
        })
    
    return elements


def extract_filters(soup: BeautifulSoup, platform: str) -> list[dict]:
    """Extract filter sections from e-commerce platforms"""
    filters = []
    
    if platform == "flipkart":
        # Flipkart filter selectors
        filter_sections = soup.find_all("div", class_=re.compile(r"_3Ow\w+|_1UU\w+|filterSection"))
        for section in filter_sections[:20]:  # Limit to prevent overload
            header = section.find(["div", "span"], class_=re.compile(r"_2gmN\w+|_3d8x\w+|filterHeader"))
            if header:
                title = header.get_text(strip=True)
                if title and len(title) < 50:
                    options = []
                    labels = section.find_all(["label", "a", "span"], class_=re.compile(r"_3\w+|_1\w+"))
                    for label in labels[:10]:
                        opt_text = label.get_text(strip=True)
                        if opt_text and opt_text != title and len(opt_text) < 60:
                            options.append(opt_text)
                    if options:
                        filters.append({
                            "name": title,
                            "options": list(set(options))[:8]
                        })
        
        # Alternative selectors for Flipkart
        if not filters:
            sidebar = soup.find("div", class_=re.compile(r"_2kHM\w+|filterContainer"))
            if sidebar:
                sections = sidebar.find_all("section")
                for sec in sections:
                    title_el = sec.find(["h3", "div"], class_=re.compile(r"_2SBC\w+"))
                    if title_el:
                        title = title_el.get_text(strip=True)
                        opts = [a.get_text(strip=True) for a in sec.find_all("a")[:8]]
                        if title and opts:
                            filters.append({"name": title, "options": opts})
    
    elif platform == "amazon":
        # Amazon filter selectors
        filter_divs = soup.find_all("div", id=re.compile(r"p_\d+|brandsRefinements|priceRefinements"))
        for div in filter_divs[:15]:
            header = div.find(["h2", "span", "div"], class_=re.compile(r"a-size-base"))
            if header:
                title = header.get_text(strip=True)
                options = []
                spans = div.find_all("span", class_=re.compile(r"a-size-base"))
                for span in spans[:8]:
                    opt = span.get_text(strip=True)
                    if opt and opt != title:
                        options.append(opt)
                if title and options:
                    filters.append({"name": title, "options": options})
    
    # Generic fallback for other sites
    if not filters:
        sidebar = soup.find(["aside", "nav", "div"], class_=re.compile(r"filter|sidebar|facet", re.I))
        if sidebar:
            headers = sidebar.find_all(["h3", "h4", "span", "div"], limit=10)
            for h in headers:
                text = h.get_text(strip=True)
                if text and 2 < len(text) < 40:
                    filters.append({"name": text, "options": []})
    
    return filters[:15]  # Limit total filters


def extract_products(soup: BeautifulSoup, platform: str, base_url: str) -> list[dict]:
    """Extract product data from search results"""
    products = []
    
    if platform == "flipkart":
        # Multiple Flipkart product card selectors - try different strategies
        product_cards = soup.find_all("div", {"data-id": True})
        if not product_cards:
            # Try finding product containers by common patterns
            product_cards = soup.find_all("div", class_=re.compile(r"_1AtVb|_4ddWX|_2kHM|_13oc-|_1xHGt|slAVV|CXW8m|tUxRF"))
        if not product_cards:
            product_cards = soup.find_all("a", class_=re.compile(r"_1fQZ|_2rpw|CGtC9|IRpwT|VJA3r|rPDeLR|s1Q9rs"))
        if not product_cards:
            # Fallback: find all product-like links
            product_cards = soup.find_all("a", href=re.compile(r"/p/|/product"))
        
        for card in product_cards[:50]:
            product = {}
            
            # Title extraction - multiple strategies
            title = None
            
            # Strategy 1: Find by common title class patterns
            title_el = card.find(["a", "div", "span"], class_=re.compile(r"IRpwT|_4rR01|s1Q9r|wjcEI|KzDlH|_2WkVR|WKTcLC|Xbd0Sd|syl9yP|_2mylT|BwBZTg"))
            if title_el:
                title = title_el.get_text(strip=True)
            
            # Strategy 2: Look for title attribute on links
            if not title:
                link_with_title = card.find("a", {"title": True})
                if link_with_title:
                    title = link_with_title.get("title")
            
            # Strategy 3: Get text from the first meaningful link
            if not title:
                first_link = card.find("a", href=re.compile(r"/p/|/product"))
                if first_link:
                    # Get direct text or first text child
                    link_text = first_link.get_text(strip=True)
                    if link_text and len(link_text) > 5 and len(link_text) < 200:
                        title = link_text
            
            # Strategy 4: Look for img alt text as fallback
            if not title:
                img = card.find("img", {"alt": True})
                if img and img.get("alt"):
                    alt_text = img.get("alt", "").strip()
                    if alt_text and len(alt_text) > 3 and alt_text.lower() not in ["image", "product", "photo"]:
                        title = alt_text
            
            if title:
                product["title"] = title[:150]
            
            # Price extraction - multiple patterns
            price_el = card.find(["div", "span"], class_=re.compile(r"_30jeq|_1_WHN|_3I9_w|Nx9bq|hl05eU|_25b18c"))
            if not price_el:
                # Look for ₹ symbol
                price_el = card.find(string=re.compile(r'₹\s*[\d,]+'))
            if price_el:
                price_text = price_el.get_text(strip=True) if hasattr(price_el, 'get_text') else str(price_el).strip()
                if price_text:
                    product["price"] = price_text
            
            # Image extraction
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if not src and img_el.get("srcset"):
                    # Try to get first URL from srcset
                    srcset = img_el.get("srcset", "")
                    if srcset:
                        src = srcset.split(",")[0].split()[0]
                if src and not src.startswith("data:"):
                    product["image"] = urljoin(base_url, src)
            
            # Link extraction
            link_el = card.find("a", href=re.compile(r"/p/|/product|itm"))
            if not link_el:
                link_el = card.find("a", href=True)
            if link_el:
                href = link_el.get("href")
                if href and not href.startswith(("#", "javascript:")):
                    product["link"] = urljoin(base_url, href)
            
            # Rating extraction
            rating_el = card.find(["div", "span"], class_=re.compile(r"_3LWZ|hGSR|_1lRcqv|XQDdHH"))
            if rating_el:
                rating_text = rating_el.get_text(strip=True)
                if rating_text and any(c.isdigit() for c in rating_text):
                    product["rating"] = rating_text
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "amazon":
        # Amazon product selectors
        product_cards = soup.find_all("div", {"data-component-type": "s-search-result"})
        if not product_cards:
            product_cards = soup.find_all("div", class_=re.compile(r"s-result-item|sg-col-inner"))
        if not product_cards:
            product_cards = soup.find_all("div", {"data-asin": True})
        
        for card in product_cards[:50]:
            product = {}
            
            # Title - multiple strategies
            title = None
            
            # Strategy 1: Standard Amazon title span
            title_el = card.find("span", class_=re.compile(r"a-text-normal|a-size-medium|a-size-base-plus"))
            if title_el:
                title = title_el.get_text(strip=True)
            
            # Strategy 2: Look in h2 tags (common for search results)
            if not title:
                h2 = card.find("h2")
                if h2:
                    title = h2.get_text(strip=True)
            
            # Strategy 3: Title from link
            if not title:
                title_link = card.find("a", class_=re.compile(r"a-link-normal.*a-text-normal"))
                if title_link:
                    title = title_link.get_text(strip=True)
            
            # Strategy 4: Alt text from image
            if not title:
                img = card.find("img", {"alt": True})
                if img and img.get("alt"):
                    alt = img.get("alt", "").strip()
                    if alt and len(alt) > 5:
                        title = alt
            
            if title:
                product["title"] = title[:150]
            
            # Price - multiple strategies
            price_el = card.find("span", class_="a-price-whole")
            if price_el:
                price_fraction = card.find("span", class_="a-price-fraction")
                fraction = price_fraction.get_text(strip=True) if price_fraction else "00"
                product["price"] = "₹" + price_el.get_text(strip=True).replace(",", "") + "." + fraction
            else:
                # Fallback: look for price in a-offscreen or a-price
                price_container = card.find("span", class_="a-price")
                if price_container:
                    offscreen = price_container.find("span", class_="a-offscreen")
                    if offscreen:
                        product["price"] = offscreen.get_text(strip=True)
            
            # Image
            img_el = card.find("img", class_=re.compile(r"s-image"))
            if not img_el:
                img_el = card.find("img", {"data-image-latency": True})
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = src
            
            # Link
            link_el = card.find("a", class_=re.compile(r"a-link-normal"), href=re.compile(r"/dp/|/gp/"))
            if not link_el:
                link_el = card.find("a", href=re.compile(r"/dp/|/gp/"))
            if link_el and link_el.get("href"):
                href = link_el.get("href")
                if not href.startswith("http"):
                    href = urljoin(base_url, href)
                product["link"] = href
            
            # Rating
            rating_el = card.find("span", class_="a-icon-alt")
            if rating_el:
                product["rating"] = rating_el.get_text(strip=True)
            else:
                # Alternative rating location
                rating_el = card.find("i", class_=re.compile(r"a-star"))
                if rating_el:
                    rating_span = rating_el.find("span", class_="a-icon-alt")
                    if rating_span:
                        product["rating"] = rating_span.get_text(strip=True)
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "myntra":
        # Myntra product selectors
        product_cards = soup.find_all("li", class_=re.compile(r"product-base"))
        if not product_cards:
            product_cards = soup.find_all("div", class_=re.compile(r"product-productMetaInfo|product-sliderContainer"))
        
        for card in product_cards[:30]:
            product = {}
            
            # Title - brand + product name
            brand_el = card.find(["h3", "div", "span"], class_=re.compile(r"product-brand|brand-name"))
            name_el = card.find(["h4", "div", "span"], class_=re.compile(r"product-product|product-name"))
            brand = brand_el.get_text(strip=True) if brand_el else ""
            name = name_el.get_text(strip=True) if name_el else ""
            if brand or name:
                product["title"] = f"{brand} {name}".strip()[:120]
            
            # Price
            price_el = card.find(["span", "div"], class_=re.compile(r"product-discountedPrice|product-price"))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True)
            if link_el:
                product["link"] = urljoin(base_url, link_el.get("href"))
            
            # Rating
            rating_el = card.find(["span", "div"], class_=re.compile(r"product-ratingsContainer|rating"))
            if rating_el:
                product["rating"] = rating_el.get_text(strip=True)
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "ajio":
        # AJIO product selectors
        product_cards = soup.find_all("div", class_=re.compile(r"item|rilrtl-products-list__item|product"))
        if not product_cards:
            product_cards = soup.find_all("div", {"data-testid": re.compile(r"product")})
        
        for card in product_cards[:30]:
            product = {}
            
            # Title
            brand_el = card.find(["div", "span"], class_=re.compile(r"brand|nameCls"))
            name_el = card.find(["div", "span"], class_=re.compile(r"name|product-name"))
            brand = brand_el.get_text(strip=True) if brand_el else ""
            name = name_el.get_text(strip=True) if name_el else ""
            if brand or name:
                product["title"] = f"{brand} {name}".strip()[:120]
            
            # Price
            price_el = card.find(["span", "div"], class_=re.compile(r"price|orginal-price|sale-price"))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True)
            if link_el:
                product["link"] = urljoin(base_url, link_el.get("href"))
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "nykaa":
        # Nykaa Fashion product selectors
        product_cards = soup.find_all("div", class_=re.compile(r"product-listing|productWrapper|product-box"))
        if not product_cards:
            product_cards = soup.find_all("a", class_=re.compile(r"product"))
        
        for card in product_cards[:30]:
            product = {}
            
            # Title
            title_el = card.find(["h3", "div", "span"], class_=re.compile(r"product-name|title|brand"))
            if title_el:
                product["title"] = title_el.get_text(strip=True)[:120]
            
            # Price
            price_el = card.find(["span", "div"], class_=re.compile(r"price|offer-price|final-price"))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True) if card.name != "a" else card
            if link_el and link_el.get("href"):
                product["link"] = urljoin(base_url, link_el.get("href"))
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "tatacliq":
        # Tata CLiQ product selectors
        product_cards = soup.find_all("div", class_=re.compile(r"ProductModule|product-card|ProductBase"))
        if not product_cards:
            product_cards = soup.find_all("div", {"data-testid": re.compile(r"product")})
        
        for card in product_cards[:30]:
            product = {}
            
            # Title
            brand_el = card.find(["div", "span", "a"], class_=re.compile(r"ProductModule__brand|brand"))
            name_el = card.find(["div", "span", "a"], class_=re.compile(r"ProductModule__product|product-name"))
            brand = brand_el.get_text(strip=True) if brand_el else ""
            name = name_el.get_text(strip=True) if name_el else ""
            if brand or name:
                product["title"] = f"{brand} {name}".strip()[:120]
            
            # Price
            price_el = card.find(["span", "div"], class_=re.compile(r"ProductModule__price|price|sale"))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True)
            if link_el:
                product["link"] = urljoin(base_url, link_el.get("href"))
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    elif platform == "meesho":
        # Meesho product selectors
        product_cards = soup.find_all("div", class_=re.compile(r"ProductList|product-card|Product"))
        if not product_cards:
            product_cards = soup.find_all("div", {"data-testid": re.compile(r"product")})
        
        for card in product_cards[:30]:
            product = {}
            
            # Title
            title_el = card.find(["p", "div", "span"], class_=re.compile(r"product-title|ProductTitle|name"))
            if title_el:
                product["title"] = title_el.get_text(strip=True)[:120]
            
            # Price
            price_el = card.find(["span", "div", "h5"], class_=re.compile(r"price|Price|amount"))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src:
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True)
            if link_el:
                product["link"] = urljoin(base_url, link_el.get("href"))
            
            # Rating
            rating_el = card.find(["span", "div"], class_=re.compile(r"rating|Rating"))
            if rating_el:
                product["rating"] = rating_el.get_text(strip=True)
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    # Generic fallback for any platform
    if not products:
        # Try to find any product-like cards
        generic_cards = soup.find_all(["div", "article", "li"], class_=re.compile(r"product|item|card", re.I))[:30]
        for card in generic_cards:
            product = {}
            
            # Title - try common patterns
            title_el = card.find(["h2", "h3", "h4", "a", "span"], class_=re.compile(r"title|name|product", re.I))
            if title_el:
                product["title"] = title_el.get_text(strip=True)[:120]
            
            # Price
            price_el = card.find(["span", "div"], class_=re.compile(r"price|cost|amount", re.I))
            if price_el:
                product["price"] = price_el.get_text(strip=True)
            
            # Image
            img_el = card.find("img")
            if img_el:
                src = img_el.get("src") or img_el.get("data-src")
                if src and not src.startswith("data:"):
                    product["image"] = urljoin(base_url, src)
            
            # Link
            link_el = card.find("a", href=True)
            if link_el:
                href = link_el.get("href")
                if href and not href.startswith(("#", "javascript:")):
                    product["link"] = urljoin(base_url, href)
            
            if product.get("title") or product.get("image"):
                products.append(product)
    
    return products


# API Endpoints
@app.get("/")
async def root():
    return {"message": "Visual Web Scraping Tool API", "status": "running"}


async def scrape_with_browser(p, url: str, browser_type: str = "chromium") -> str:
    """Helper function to scrape a page with specified browser type"""
    browser = None
    context = None
    page = None
    content = None
    
    try:
        # Select browser type
        if browser_type == "firefox":
            browser = await p.firefox.launch(headless=True)
        elif browser_type == "webkit":
            browser = await p.webkit.launch(headless=True)
        else:
            browser = await p.chromium.launch(
                headless=True,
                args=[
                    '--no-sandbox',
                    '--disable-setuid-sandbox', 
                    '--disable-dev-shm-usage',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-infobars',
                    '--no-first-run',
                    '--mute-audio',
                ]
            )
        
        # Create context with realistic fingerprint
        context = await browser.new_context(
            viewport={"width": 1920, "height": 1080},
            user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
            ignore_https_errors=True,
            java_script_enabled=True,
            locale="en-US",
            timezone_id="America/New_York",
            color_scheme="light",
            extra_http_headers={
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
                "Accept-Encoding": "gzip, deflate, br",
                "Sec-Fetch-Dest": "document",
                "Sec-Fetch-Mode": "navigate",
                "Sec-Fetch-Site": "none",
                "Sec-Fetch-User": "?1",
            }
        )
        
        page = await context.new_page()
        
        # Stealth script
        await page.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
            Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
            Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
            window.chrome = { runtime: {} };
        """)
        
        # Random delay
        await asyncio.sleep(random.uniform(0.3, 1.0))
        
        # Navigate
        print(f"[{browser_type}] Navigating to {url}...")
        try:
            response = await page.goto(url, wait_until="domcontentloaded", timeout=30000)
            if response and response.status in [403, 429]:
                raise Exception(f"HTTP {response.status} - Access blocked")
        except Exception as nav_err:
            # Try simpler wait strategy
            print(f"[{browser_type}] First attempt failed: {nav_err}, retrying...")
            await page.goto(url, wait_until="commit", timeout=20000)
        
        # Wait for content
        await asyncio.sleep(random.uniform(1.0, 2.0))
        
        # Get content
        content = await page.content()
        print(f"[{browser_type}] Got content, length: {len(content)}")
        
        return content
        
    finally:
        if page:
            try:
                await page.close()
            except:
                pass
        if context:
            try:
                await context.close()
            except:
                pass
        if browser:
            try:
                await browser.close()
            except:
                pass


@app.post("/api/discover")
async def discover_elements(request: URLRequest):
    """
    Discover scrapable HTML elements from a URL using Playwright
    """
    url = str(request.url)
    content = None
    last_error = None
    
    # Try different browsers in order of likelihood to work
    browsers_to_try = ["chromium", "firefox"]
    
    try:
        async with async_playwright() as p:
            for browser_type in browsers_to_try:
                try:
                    print(f"Trying {browser_type} for {url}...")
                    content = await scrape_with_browser(p, url, browser_type)
                    if content and len(content) > 100:
                        print(f"Success with {browser_type}")
                        break
                except Exception as browser_err:
                    print(f"{browser_type} failed: {browser_err}")
                    last_error = browser_err
                    continue
            
            if not content:
                if last_error:
                    raise last_error
                raise Exception("All browsers failed to load the page")
        
        # Parse with BeautifulSoup (after browser is closed)
        if not content:
            raise Exception("No content retrieved from page")
        
        soup = BeautifulSoup(content, "lxml")
        
        # Check if page was blocked by bot detection
        page_text = soup.get_text().lower()
        title_text = soup.find("title")
        title_str = title_text.get_text().lower() if title_text else ""
        
        # Common bot blocking indicators
        blocking_indicators = [
            "access denied",
            "access to this page has been denied",
            "please verify you are a human",
            "are you a robot",
            "captcha",
            "cloudflare",
            "just a moment",
            "checking your browser",
            "please enable javascript",
            "bot detected",
            "automated access",
            "please contact your administrator",
            "something went wrong",
            "error 403",
            "forbidden",
            "blocked",
            "unusual traffic",
            "too many requests",
            "rate limit"
        ]
        
        is_blocked = False
        blocking_reason = None
        for indicator in blocking_indicators:
            if indicator in page_text or indicator in title_str:
                is_blocked = True
                blocking_reason = indicator
                break
        
        # Also check if page content is suspiciously short with error message
        if len(content) < 5000 and is_blocked:
            raise HTTPException(
                status_code=403,
                detail=f"Website blocked automated access. Detected: '{blocking_reason}'. This site has bot protection that cannot be bypassed. Try a different website."
            )
        
        elements = extract_elements(soup, url)
        
        # Get page metadata
        title = soup.find("title")
        meta_desc = soup.find("meta", attrs={"name": "description"})
        
        return {
            "success": True,
            "url": url,
            "metadata": {
                "title": title.get_text(strip=True) if title else "No Title",
                "description": meta_desc.get("content", "")[:200] if meta_desc else ""
            },
            "elements": elements,
            "summary": {
                "total_headings": len(elements["headings"]),
                "total_links": len(elements["links"]),
                "total_images": len(elements["images"]),
                "total_divs": elements["divs"],
                "total_spans": elements["spans"],
                "total_paragraphs": len(elements["paragraphs"]),
                "total_buttons": len(elements["buttons"]),
                "total_inputs": len(elements["inputs"]),
                "total_forms": len(elements["forms"])
            },
            "warning": f"Possible bot detection encountered: '{blocking_reason}'" if is_blocked else None
        }
    
    except PlaywrightTimeout:
        raise HTTPException(status_code=408, detail="Page load timeout - the website took too long to respond")
    except HTTPException:
        raise
    except Exception as e:
        error_msg = str(e)
        print(f"Discover error traceback:\n{traceback.format_exc()}")
        
        if "closed" in error_msg.lower() or "Target page" in error_msg:
            raise HTTPException(
                status_code=500, 
                detail="Browser connection lost. The page may have closed unexpectedly. This can happen if: 1) The page blocks automated browsers, 2) The page takes too long to load, 3) Network issues. Please try a different URL or try again."
            )
        raise HTTPException(status_code=500, detail=f"Scraping error: {error_msg}")


@app.post("/api/search-scrape")
async def search_scrape(request: SearchScrapeRequest):
    """
    Perform search on e-commerce platforms and extract products with filters
    Supports multi-page scraping for more results
    """
    platform = request.platform.lower()
    query = request.query
    scroll_count = request.scroll_count
    page_count = min(max(request.page_count, 1), 10)  # Limit to 1-10 pages
    
    # Platform configurations
    platforms = {
        "flipkart": {
            "url": "https://www.flipkart.com",
            "search_selector": "input[name='q']",
            "search_button": "button[type='submit']",
            "close_popup": "button._2KpZ6l._2doB4z",
            "next_page_selector": "a._1LKTO3:has-text('Next'), a[class*='next'], nav a:has-text('Next'), span:has-text('Next')",
            "page_param": "page",
        },
        "amazon": {
            "url": "https://www.amazon.in",
            "search_selector": "#twotabsearchtextbox",
            "search_button": "#nav-search-submit-button",
            "next_page_selector": "a.s-pagination-next, a:has-text('Next')",
            "page_param": "page",
        },
        "myntra": {
            "url": "https://www.myntra.com",
            "search_selector": "input.desktop-searchBar",
            "search_button": "a.desktop-submit",
            "alt_search": True,
            "next_page_selector": "li.pagination-next a, a:has-text('Next')",
            "page_param": "p",
        },
        "ajio": {
            "url": "https://www.ajio.com",
            "search_selector": "input[name='searchVal']",
            "search_button": "button.ic-search",
            "alt_search": True,
            "next_page_selector": "a.pagination-next, button:has-text('Next')",
            "page_param": "page",
        },
        "nykaa": {
            "url": "https://www.nykaafashion.com",
            "search_selector": "input[type='search']",
            "search_button": "button[type='submit']",
            "alt_search": True,
            "next_page_selector": "a:has-text('Next'), button:has-text('Next')",
            "page_param": "page_no",
        },
        "tatacliq": {
            "url": "https://www.tatacliq.com",
            "search_selector": "input[data-testid='search-input']",
            "search_button": "button[data-testid='search-button']",
            "alt_search": True,
            "next_page_selector": "a:has-text('Next'), button:has-text('>')",
            "page_param": "page",
        },
        "meesho": {
            "url": "https://www.meesho.com",
            "search_selector": "input[placeholder*='Search']",
            "search_button": "button[type='submit']",
            "alt_search": True,
            "next_page_selector": "button:has-text('Next'), a:has-text('Next')",
            "page_param": "page",
        },
    }
    
    if platform not in platforms:
        raise HTTPException(status_code=400, detail=f"Unsupported platform. Use: {list(platforms.keys())}")
    
    config = platforms[platform]
    
    browser = None
    context = None
    page = None
    all_contents = []
    final_url = None
    pages_scraped = 0
    
    try:
        async with async_playwright() as p:
            try:
                browser = await p.chromium.launch(
                    headless=True,
                    args=['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
                )
                context = await browser.new_context(
                    viewport={"width": 1920, "height": 1080},
                    user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                    ignore_https_errors=True
                )
                page = await context.new_page()
                
                # Navigate to platform
                try:
                    await page.goto(config["url"], wait_until="domcontentloaded", timeout=30000)
                except PlaywrightTimeout:
                    await page.goto(config["url"], wait_until="load", timeout=20000)
                
                await page.wait_for_load_state("domcontentloaded", timeout=10000)
                await page.wait_for_timeout(2000)
                
                # Close Flipkart login popup if exists
                if platform == "flipkart":
                    try:
                        close_btn = page.locator("button._2KpZ6l._2doB4z, button[class*='close'], span[role='button']")
                        if await close_btn.count() > 0:
                            await close_btn.first.click()
                            await page.wait_for_timeout(500)
                    except:
                        pass
                
                # Search for product
                try:
                    search_input = page.locator(config["search_selector"])
                    await search_input.wait_for(state="visible", timeout=10000)
                    await search_input.fill(query)
                    await page.wait_for_timeout(500)
                except Exception as search_err:
                    raise Exception(f"Failed to find or fill search input: {str(search_err)}")
                
                # Submit search
                try:
                    if config.get("alt_search"):
                        await search_input.press("Enter")
                    else:
                        search_btn = page.locator(config["search_button"])
                        await search_btn.click(timeout=5000)
                except:
                    try:
                        await search_input.press("Enter")
                    except:
                        raise Exception("Failed to submit search")
                
                # Wait for results
                await page.wait_for_load_state("domcontentloaded", timeout=15000)
                await page.wait_for_timeout(3000)
                
                # Scrape multiple pages
                for current_page in range(page_count):
                    print(f"[{platform}] Scraping page {current_page + 1} of {page_count}...")
                    
                    # Scroll to load lazy content
                    try:
                        for i in range(scroll_count):
                            await page.evaluate("window.scrollBy(0, window.innerHeight)")
                            await page.wait_for_timeout(800)
                        
                        # Scroll back to top
                        await page.evaluate("window.scrollTo(0, 0)")
                        await page.wait_for_timeout(500)
                    except Exception as scroll_err:
                        print(f"Scroll error (non-critical): {scroll_err}")
                    
                    # Get page content
                    try:
                        if current_page == 0:
                            final_url = page.url
                        content = await page.content()
                        all_contents.append(content)
                        pages_scraped += 1
                        print(f"[{platform}] Page {current_page + 1} scraped, content length: {len(content)}")
                    except Exception as content_err:
                        print(f"Failed to get page {current_page + 1} content: {str(content_err)}")
                        break
                    
                    # Navigate to next page if not the last page
                    if current_page < page_count - 1:
                        try:
                            # Try clicking Next button
                            next_btn = page.locator(config.get("next_page_selector", "a:has-text('Next')"))
                            if await next_btn.count() > 0:
                                await next_btn.first.click()
                                await page.wait_for_load_state("domcontentloaded", timeout=15000)
                                await page.wait_for_timeout(2000)
                            else:
                                # Try URL-based pagination
                                current_url = page.url
                                if "?" in current_url:
                                    if config["page_param"] in current_url:
                                        # Replace existing page param
                                        new_url = re.sub(
                                            f'{config["page_param"]}=\\d+',
                                            f'{config["page_param"]}={current_page + 2}',
                                            current_url
                                        )
                                    else:
                                        new_url = f"{current_url}&{config['page_param']}={current_page + 2}"
                                else:
                                    new_url = f"{current_url}?{config['page_param']}={current_page + 2}"
                                
                                await page.goto(new_url, wait_until="domcontentloaded", timeout=15000)
                                await page.wait_for_timeout(2000)
                        except Exception as nav_err:
                            print(f"Could not navigate to page {current_page + 2}: {nav_err}")
                            break
                
            finally:
                # Always close browser resources
                try:
                    if page:
                        await page.close()
                except:
                    pass
                try:
                    if context:
                        await context.close()
                except:
                    pass
                try:
                    if browser:
                        await browser.close()
                except:
                    pass
        
        # Parse content from all pages (after browser is closed)
        if not all_contents:
            raise Exception("No content retrieved from any page")
        
        all_products = []
        all_filters = []
        all_images = []
        seen_product_ids = set()
        
        for page_content in all_contents:
            soup = BeautifulSoup(page_content, "lxml")
        
        # Extract products
            page_products = extract_products(soup, platform, final_url or config["url"])
            
            # Deduplicate products by title+price combination
            for product in page_products:
                product_id = f"{product.get('title', '')[:50]}_{product.get('price', '')}"
                if product_id not in seen_product_ids:
                    seen_product_ids.add(product_id)
                    all_products.append(product)
            
            # Extract filters (only from first page)
            if not all_filters:
                all_filters = extract_filters(soup, platform)
        
        # Extract all images from search results
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src")
            if src and not src.startswith("data:"):
                full_src = urljoin(final_url or config["url"], src)
                if any(ext in full_src.lower() for ext in [".jpg", ".jpeg", ".png", ".webp", ".gif"]):
                    all_images.append(full_src)
        
        return {
            "success": True,
            "platform": platform,
            "query": query,
            "result_url": final_url or config["url"],
            "products": all_products,
            "filters": all_filters,
            "all_images": list(set(all_images))[:200],  # Increased limit for multi-page
            "pages_scraped": pages_scraped,
            "summary": {
                "total_products": len(all_products),
                "total_filters": len(all_filters),
                "total_images": len(set(all_images)),
                "pages_scraped": pages_scraped
            }
        }
    
    except PlaywrightTimeout:
        raise HTTPException(status_code=408, detail="Search timeout - the page took too long to load. Please try again.")
    except HTTPException:
        raise
    except Exception as e:
        error_msg = str(e)
        if "Target page, context or browser has been closed" in error_msg:
            raise HTTPException(
                status_code=500, 
                detail="Browser connection lost during scraping. This may happen if the page takes too long to load or blocks automated browsers. Please try again."
            )
        raise HTTPException(status_code=500, detail=f"Search scrape error: {error_msg}")


@app.post("/api/download-images")
async def download_images(request: ImageDownloadRequest):
    """
    Download multiple images and return as a ZIP file
    """
    image_urls = request.image_urls
    
    if not image_urls:
        raise HTTPException(status_code=400, detail="No image URLs provided")
    
    if len(image_urls) > 100:
        image_urls = image_urls[:100]  # Limit to 100 images
    
    # Create ZIP in memory
    zip_buffer = io.BytesIO()
    
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
            for i, url in enumerate(image_urls):
                try:
                    # Extract filename from URL
                    parsed = urlparse(url)
                    filename = parsed.path.split("/")[-1]
                    if not filename or "." not in filename:
                        ext = ".jpg"
                        if ".png" in url.lower():
                            ext = ".png"
                        elif ".webp" in url.lower():
                            ext = ".webp"
                        elif ".gif" in url.lower():
                            ext = ".gif"
                        filename = f"image_{i+1}{ext}"
                    else:
                        # Clean filename
                        filename = f"{i+1}_{filename}"
                    
                    # Download image
                    response = await client.get(url, headers={
                        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
                    })
                    
                    if response.status_code == 200:
                        zip_file.writestr(filename, response.content)
                
                except Exception as e:
                    continue  # Skip failed images
    
    zip_buffer.seek(0)
    
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=scraped_images.zip"}
    )


@app.post("/api/export/json")
async def export_json(data: dict):
    """Export data as JSON file"""
    json_content = json.dumps(data, indent=2, ensure_ascii=False)
    return Response(
        content=json_content,
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=scraped_data.json"}
    )


@app.post("/api/export/csv")
async def export_csv(products: list[dict]):
    """Export products as CSV file"""
    if not products:
        raise HTTPException(status_code=400, detail="No products to export")
    
    # Get all unique keys
    all_keys = set()
    for product in products:
        all_keys.update(product.keys())
    
    headers = sorted(list(all_keys))
    
    # Build CSV content
    lines = [",".join(headers)]
    for product in products:
        row = []
        for key in headers:
            value = str(product.get(key, "")).replace('"', '""').replace("\n", " ")
            row.append(f'"{value}"')
        lines.append(",".join(row))
    
    csv_content = "\n".join(lines)
    
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=products.csv"}
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

