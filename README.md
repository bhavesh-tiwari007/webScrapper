# Visual Web Scraping Tool 🕷️

A powerful visual web scraping tool built with Next.js 14, FastAPI, Playwright, and BeautifulSoup4. Extract data from any website with ease!

![Tech Stack](https://img.shields.io/badge/Next.js-14-black?style=flat-square&logo=next.js)
![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688?style=flat-square&logo=fastapi)
![Playwright](https://img.shields.io/badge/Playwright-1.41-2EAD33?style=flat-square&logo=playwright)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=flat-square&logo=tailwind-css)

## ✨ Features

### 🔍 Visual Element Discovery
- Enter any URL and discover all scrapable HTML elements
- Hierarchical view of headings, links, images, buttons, forms, and more
- Real-time element counting and preview

### 🛒 Search & Scrape (E-commerce)
- Automated search scraping for Flipkart and Amazon India
- Extract product titles, prices, ratings, and images
- Handles lazy-loading with automatic scrolling
- Filter discovery from platform sidebars

### 📦 Export Options
- **JSON Export**: Full data structure with metadata
- **CSV Export**: Products in spreadsheet format
- **ZIP Download**: Bulk download all scraped images

### 🎨 Modern UI
- Dark theme with glass morphism effects
- Responsive dashboard layout
- Real-time loading states and notifications
- Beautiful animations and transitions

## 🚀 Quick Start

### Prerequisites
- Python 3.9+
- Node.js 18+
- npm or yarn

### Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Install Playwright browsers
playwright install chromium

# Start the server
python main.py
```

The API will be available at `http://localhost:8000`

### Frontend Setup

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:3000`

## 📡 API Endpoints

### `POST /api/discover`
Discover scrapable elements on any webpage.

**Request Body:**
```json
{
  "url": "https://example.com"
}
```

### `POST /api/search-scrape`
Perform automated search and scrape on e-commerce platforms.

**Request Body:**
```json
{
  "platform": "flipkart",
  "query": "iPhone 15",
  "scroll_count": 3
}
```

### `POST /api/download-images`
Download multiple images as a ZIP archive.

**Request Body:**
```json
{
  "image_urls": ["https://...", "https://..."]
}
```

### `POST /api/export/json`
Export any data as a JSON file.

### `POST /api/export/csv`
Export product data as a CSV file.

## 🏗️ Project Structure

```
Web_scrapper/
├── backend/
│   ├── main.py              # FastAPI application
│   ├── requirements.txt     # Python dependencies
│   └── venv/               # Virtual environment
│
├── frontend/
│   ├── src/
│   │   └── app/
│   │       ├── page.tsx     # Main dashboard
│   │       ├── layout.tsx   # App layout
│   │       └── globals.css  # Global styles
│   ├── package.json
│   └── tailwind.config.ts
│
└── README.md
```

## 🛠️ Tech Stack

### Frontend
- **Next.js 14** - React framework with App Router
- **Tailwind CSS** - Utility-first CSS framework
- **Lucide React** - Beautiful icon library
- **TypeScript** - Type-safe JavaScript

### Backend
- **FastAPI** - Modern Python web framework
- **Playwright** - Browser automation for dynamic content
- **BeautifulSoup4** - HTML parsing and extraction
- **HTTPX** - Async HTTP client

## 🎯 Usage Examples

### 1. Discover Elements on Any Website
1. Enter a URL in the "Website URL" input
2. Click "Discover Elements"
3. Browse discovered elements in the sidebar
4. Click on element types to see details

### 2. Scrape Products from Flipkart
1. Switch to "Search" tab
2. Select "Flipkart" platform
3. Enter search query (e.g., "iPhone 15")
4. Click "Search & Scrape"
5. View products in the grid
6. Export as JSON/CSV or download images

### 3. Download Product Images
1. After a search, go to "Images" tab
2. Select images or use "Select All"
3. Click "Download Images" in the right sidebar
4. Receive a ZIP file with all images

## ⚠️ Important Notes

- **Rate Limiting**: Be respectful of websites' resources. Add delays between requests for production use.
- **Terms of Service**: Ensure you comply with websites' terms of service before scraping.
- **Dynamic Content**: Playwright handles JavaScript-rendered content, but some sites may block automated browsers.
- **Selectors**: E-commerce site layouts change frequently. Selectors may need updates.

## 📝 License

MIT License - feel free to use this project for personal or commercial purposes.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

---

Built with ❤️ using Next.js, FastAPI, and Playwright

