"use client";

import { useState, useCallback, useEffect } from "react";
import {
  Globe,
  Search,
  Image as ImageIcon,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderArchive,
  Loader2,
  Link2,
  Type,
  Box,
  Grid3X3,
  Tag,
  MousePointer,
  FormInput,
  FileText,
  ChevronRight,
  ChevronLeft,
  Zap,
  Filter,
  ShoppingCart,
  Star,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Layers,
  AlertCircle,
  CheckCircle2,
  X,
  Command,
  ArrowRight,
  Database,
  Cpu,
  Code2,
  ImagePlus,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

// Pagination constants
const ITEMS_PER_PAGE = 50;

// API Base URL
const API_BASE = "http://localhost:8000";

// Types
interface ElementSummary {
  total_headings: number;
  total_links: number;
  total_images: number;
  total_divs: number;
  total_spans: number;
  total_paragraphs: number;
  total_buttons: number;
  total_inputs: number;
  total_forms: number;
}

interface ScrapedElements {
  headings: Array<{ level: number; text: string; tag: string }>;
  links: Array<{ text: string; href: string; tag: string }>;
  images: Array<{ src: string; alt: string; tag: string }>;
  divs: number;
  spans: number;
  paragraphs: Array<{ text: string; tag: string }>;
  buttons: Array<{ text: string; tag: string }>;
  inputs: Array<{ type: string; name: string; placeholder: string; tag: string }>;
  forms: Array<{ action: string; method: string; tag: string }>;
}

interface DiscoverResponse {
  success: boolean;
  url: string;
  metadata: { title: string; description: string };
  elements: ScrapedElements;
  summary: ElementSummary;
}

interface Product {
  title?: string;
  price?: string;
  image?: string;
  link?: string;
  rating?: string;
}

interface FilterItem {
  name: string;
  options: string[];
}

interface SearchResponse {
  success: boolean;
  platform: string;
  query: string;
  result_url: string;
  products: Product[];
  filters: FilterItem[];
  all_images: string[];
  pages_scraped?: number;
  summary: {
    total_products: number;
    total_filters: number;
    total_images: number;
    pages_scraped?: number;
  };
}

type TabType = "discover" | "search" | "images";

// Tab configuration
const tabs = [
  { id: "discover" as TabType, icon: Globe, label: "Discover", shortcut: "D" },
  { id: "search" as TabType, icon: ShoppingCart, label: "Products", shortcut: "P" },
  { id: "images" as TabType, icon: ImageIcon, label: "Gallery", shortcut: "G" },
];

export default function Home() {
  // State
  const [activeTab, setActiveTab] = useState<TabType>("discover");
  const [url, setUrl] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [platform, setPlatform] = useState("flipkart");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Discover state
  const [discoverData, setDiscoverData] = useState<DiscoverResponse | null>(null);
  const [selectedElementType, setSelectedElementType] = useState<string | null>(null);

  // Search state
  const [searchData, setSearchData] = useState<SearchResponse | null>(null);
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [pageCount, setPageCount] = useState(1); // Number of pages to scrape (1-10)

  // Pagination state
  const [productPage, setProductPage] = useState(1);
  const [imagePage, setImagePage] = useState(1);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        if (e.key === "d") {
          e.preventDefault();
          setActiveTab("discover");
        } else if (e.key === "p") {
          e.preventDefault();
          setActiveTab("search");
        } else if (e.key === "g") {
          e.preventDefault();
          setActiveTab("images");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Discover Elements
  const handleDiscover = useCallback(async () => {
    if (!url) {
      setError("Please enter a URL to discover elements");
      return;
    }

    setIsLoading(true);
    setError(null);
    setDiscoverData(null);

    try {
      const response = await fetch(`${API_BASE}/api/discover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to discover elements";
        try {
          const err = await response.json();
          errorMessage = err.detail || err.message || errorMessage;
        } catch {
          errorMessage = `Server error: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data: DiscoverResponse = await response.json();
      setDiscoverData(data);
      setSuccess(`Found ${data.summary.total_links} links, ${data.summary.total_images} images, and more!`);
    } catch (err) {
      let errorMsg = "An unexpected error occurred";
      if (err instanceof TypeError && err.message.includes("fetch")) {
        errorMsg = "Network error: Could not connect to the server. Please ensure the backend is running.";
      } else if (err instanceof Error) {
        errorMsg = err.message;
      }
      setError(errorMsg);
      console.error("Discover error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [url]);

  // Search Scrape
  const handleSearchScrape = useCallback(async () => {
    if (!searchQuery) {
      setError("Please enter a search query");
      return;
    }

    setIsLoading(true);
    setError(null);
    setSearchData(null);

    try {
      const response = await fetch(`${API_BASE}/api/search-scrape`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          query: searchQuery,
          scroll_count: 3,
          page_count: pageCount,
        }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to scrape search results";
        try {
          const err = await response.json();
          errorMessage = err.detail || err.message || errorMessage;
        } catch {
          errorMessage = `Server error: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data: SearchResponse = await response.json();
      setSearchData(data);
      setProductPage(1); // Reset pagination
      setImagePage(1);
      const pagesMsg = pageCount > 1 ? ` from ${data.pages_scraped || pageCount} pages` : '';
      setSuccess(`Found ${data.summary.total_products} products and ${data.summary.total_images} images${pagesMsg}!`);
    } catch (err) {
      let errorMsg = "An unexpected error occurred";
      if (err instanceof TypeError && err.message.includes("fetch")) {
        errorMsg = "Network error: Could not connect to the server. Please ensure the backend is running.";
      } else if (err instanceof Error) {
        errorMsg = err.message;
      }
      setError(errorMsg);
      console.error("Search scrape error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, platform, pageCount]);

  // Download Images as ZIP
  const handleDownloadImages = useCallback(async () => {
    const imagesToDownload = selectedImages.size > 0 
      ? Array.from(selectedImages)
      : searchData?.all_images || [];

    if (imagesToDownload.length === 0) {
      setError("No images to download");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/api/download-images`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_urls: imagesToDownload }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to download images";
        try {
          const err = await response.json();
          errorMessage = err.detail || err.message || errorMessage;
        } catch {
          errorMessage = `Server error: ${response.status} ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        throw new Error("Downloaded file is empty");
      }

      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `scraped_images_${Date.now()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
      setSuccess(`Successfully downloaded ${imagesToDownload.length} images!`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Download failed";
      setError(errorMsg);
      console.error("Download error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedImages, searchData]);

  // Export JSON
  const handleExportJSON = useCallback(() => {
    const data = activeTab === "discover" ? discoverData : searchData;
    if (!data) {
      setError("No data to export");
      return;
    }

    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeTab}_data.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSuccess("JSON exported successfully!");
  }, [activeTab, discoverData, searchData]);

  // Export CSV
  const handleExportCSV = useCallback(() => {
    const products = searchData?.products;
    if (!products || products.length === 0) {
      setError("No products to export");
      return;
    }

    const headers = ["title", "price", "rating", "link", "image"];
    const csvContent = [
      headers.join(","),
      ...products.map((p) =>
        headers
          .map((h) => {
            const value = p[h as keyof Product] || "";
            return `"${String(value).replace(/"/g, '""')}"`;
          })
          .join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "products.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSuccess("CSV exported successfully!");
  }, [searchData]);

  // Toggle image selection
  const toggleImageSelection = (src: string) => {
    setSelectedImages((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(src)) {
        newSet.delete(src);
      } else {
        newSet.add(src);
      }
      return newSet;
    });
  };

  // Select all images
  const selectAllImages = () => {
    if (searchData?.all_images) {
      setSelectedImages(new Set(searchData.all_images));
    }
  };

  // Clear selection
  const clearImageSelection = () => {
    setSelectedImages(new Set());
  };

  // Element type icon mapping
  const getElementIcon = (type: string) => {
    const icons: Record<string, React.ReactNode> = {
      headings: <Type className="w-4 h-4" />,
      links: <Link2 className="w-4 h-4" />,
      images: <ImageIcon className="w-4 h-4" />,
      divs: <Box className="w-4 h-4" />,
      spans: <Tag className="w-4 h-4" />,
      paragraphs: <FileText className="w-4 h-4" />,
      buttons: <MousePointer className="w-4 h-4" />,
      inputs: <FormInput className="w-4 h-4" />,
      forms: <Grid3X3 className="w-4 h-4" />,
    };
    return icons[type] || <Box className="w-4 h-4" />;
  };

  // Clear notifications after delay
  const clearNotification = () => {
    setError(null);
    setSuccess(null);
  };

  // Auto-dismiss notifications after 5 seconds
  useEffect(() => {
    if (error || success) {
      const timer = setTimeout(() => {
        clearNotification();
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error, success]);

  return (
    <div className="min-h-screen bg-dark-950 bg-grid bg-noise relative overflow-hidden">
      {/* Background gradient orbs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-[500px] h-[500px] bg-primary-500/10 rounded-full blur-[120px] animate-pulse-soft" />
        <div className="absolute top-1/3 -left-40 w-[400px] h-[400px] bg-accent-cyan/8 rounded-full blur-[100px]" />
        <div className="absolute -bottom-40 right-1/4 w-[500px] h-[500px] bg-accent-violet/8 rounded-full blur-[120px]" />
        {/* Center glow for content area */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[600px] bg-primary-500/5 rounded-full blur-[150px]" />
      </div>

      {/* Notifications */}
      {(error || success) && (
        <div className="fixed top-6 right-6 z-50 animate-slide-in-right max-w-md">
          <div
            className={`flex items-start gap-4 px-5 py-4 rounded-2xl shadow-2xl backdrop-blur-xl ${
              error
                ? "bg-red-950/90 border border-red-500/30 text-red-100"
                : "bg-primary-950/90 border border-primary-500/30 text-primary-100"
            }`}
          >
            <div className={`flex-shrink-0 p-2 rounded-xl ${
              error ? "bg-red-500/20" : "bg-primary-500/20"
            }`}>
              {error ? (
                <AlertCircle className="w-5 h-5 text-red-400" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-primary-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-semibold mb-0.5 ${
                error ? "text-red-200" : "text-primary-200"
              }`}>
                {error ? "Error" : "Success"}
              </p>
              <p className="text-sm leading-relaxed break-words opacity-90">
                {error || success}
              </p>
            </div>
            <button 
              onClick={clearNotification} 
              className={`flex-shrink-0 p-1.5 hover:bg-white/10 rounded-lg transition-colors ${
                error ? "text-red-300 hover:text-red-100" : "text-primary-300 hover:text-primary-100"
              }`}
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Layout */}
      <div className="relative z-10 flex h-screen">
        {/* Left Sidebar */}
        <aside className="w-80 border-r border-white/5 bg-dark-950/80 backdrop-blur-2xl flex flex-col">
          {/* Logo */}
          <div className="p-6 border-b border-white/5">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="p-3 bg-gradient-to-br from-primary-500 to-accent-cyan rounded-2xl logo-glow">
                <Sparkles className="w-6 h-6 text-white" />
                </div>
              </div>
              <div>
                <h1 className="text-xl font-bold text-white font-display tracking-tight">
                  DataHarvest
                </h1>
                <p className="text-xs text-slate-500 font-medium">Visual Web Scraper</p>
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="p-4 border-b border-white/5">
            <div className="flex gap-1.5 p-1 bg-dark-900/50 rounded-xl">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`tab-button flex-1 ${activeTab === tab.id ? "active" : ""}`}
                  title={`${tab.label} (⌘${tab.shortcut})`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span className="text-xs">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Input Section */}
          <div className="p-4 space-y-4">
            {activeTab === "discover" ? (
              <>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-400 mb-2.5">
                    <Globe className="w-4 h-4 text-primary-500" />
                    Target URL
                  </label>
                  <div className="relative group">
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="input-field pl-4 pr-10 font-mono text-sm"
                      onKeyDown={(e) => e.key === "Enter" && handleDiscover()}
        />
                    {url && (
                      <button
                        onClick={() => setUrl("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleDiscover}
                  disabled={isLoading}
                  className="btn-primary w-full flex items-center justify-center gap-2.5 group"
                >
                  {isLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Zap className="w-5 h-5 group-hover:animate-pulse" />
                      <span>Discover Elements</span>
                      <ArrowRight className="w-4 h-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-400 mb-2.5">
                    <Database className="w-4 h-4 text-accent-cyan" />
                    Platform
                  </label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="input-field text-sm"
                  >
                    <optgroup label="General E-commerce">
                    <option value="flipkart">Flipkart</option>
                    <option value="amazon">Amazon India</option>
                    </optgroup>
                    <optgroup label="Fashion & Lifestyle">
                      <option value="myntra">Myntra</option>
                      <option value="ajio">AJIO</option>
                      <option value="nykaa">Nykaa Fashion</option>
                      <option value="tatacliq">Tata CLiQ</option>
                      <option value="meesho">Meesho</option>
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-400 mb-2.5">
                    <Search className="w-4 h-4 text-accent-pink" />
                    Search Query
                  </label>
                  <div className="relative group">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="iPhone 15, MacBook Pro..."
                      className="input-field pl-4 pr-10 text-sm"
                      onKeyDown={(e) => e.key === "Enter" && handleSearchScrape()}
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-400 mb-2.5">
                    <Layers className="w-4 h-4 text-accent-cyan" />
                    Pages to Scrape
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={pageCount}
                      onChange={(e) => setPageCount(parseInt(e.target.value))}
                      className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                    />
                    <span className="w-12 text-center text-sm font-mono font-semibold text-primary-400 bg-slate-800 rounded px-2 py-1">
                      {pageCount}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5">
                    {pageCount === 1 ? 'First page only' : `Up to ${pageCount * 50}+ products`}
                  </p>
                </div>
                <button
                  onClick={handleSearchScrape}
                  disabled={isLoading}
                  className="btn-primary w-full flex items-center justify-center gap-2.5 group"
                >
                  {isLoading ? (
                    <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                      <span className="text-sm">Scraping {pageCount > 1 ? `${pageCount} pages` : ''}...</span>
                    </>
                  ) : (
                    <>
                    <Search className="w-5 h-5" />
                      <span>Search & Scrape</span>
                      <ArrowRight className="w-4 h-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {/* Scrapable Elements / Filters */}
          <div className="flex-1 overflow-hidden flex flex-col border-t border-white/5">
            <div className="p-4 pb-2">
              <h2 className="text-sm font-semibold text-slate-400 flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary-500" />
                {activeTab === "discover" ? "Scrapable Elements" : "Platform Filters"}
              </h2>
            </div>

            <div className="flex-1 overflow-y-auto sidebar px-4 pb-4">
              {activeTab === "discover" && discoverData ? (
                <div className="space-y-2 element-list">
                  {Object.entries(discoverData.summary).map(([key, value]) => {
                    const type = key.replace("total_", "");
                    return (
                      <button
                        key={key}
                        onClick={() =>
                          setSelectedElementType(
                            selectedElementType === type ? null : type
                          )
                        }
                        className={`w-full flex items-center justify-between p-3.5 rounded-xl transition-all duration-300 ${
                          selectedElementType === type
                            ? "bg-primary-500/15 border border-primary-500/25 shadow-glow-sm"
                            : "bg-dark-900/40 hover:bg-dark-800/60 border border-transparent hover:border-white/5"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-2.5 rounded-xl transition-all ${
                              selectedElementType === type
                                ? "bg-primary-500/25 text-primary-400"
                                : "bg-dark-800/60 text-slate-500"
                            }`}
                          >
                            {getElementIcon(type)}
                          </div>
                          <span className="text-sm font-medium text-slate-300 capitalize">
                            {type}
                          </span>
                        </div>
                        <span className={`text-sm font-bold px-2.5 py-1 rounded-lg ${
                          selectedElementType === type
                            ? "bg-primary-500/20 text-primary-400"
                            : "bg-dark-800/60 text-slate-400"
                        }`}>
                          {value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : searchData?.filters && searchData.filters.length > 0 ? (
                <div className="space-y-3 element-list">
                  {searchData.filters.map((filter, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-dark-900/40 rounded-xl border border-white/5 hover:border-accent-cyan/20 transition-all"
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <Filter className="w-4 h-4 text-accent-cyan" />
                        <span className="text-sm font-semibold text-slate-200">
                          {filter.name}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {filter.options.slice(0, 5).map((opt, optIdx) => (
                          <span key={optIdx} className="tag text-xs">
                            {opt}
                          </span>
                        ))}
                        {filter.options.length > 5 && (
                          <span className="tag tag-primary text-xs">
                            +{filter.options.length - 5}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <div className="p-5 bg-dark-900/40 rounded-2xl mb-4 float-animation">
                    <Layers className="w-8 h-8 text-slate-600" />
                  </div>
                  <p className="text-sm text-slate-500 max-w-[200px]">
                    {activeTab === "discover"
                      ? "Enter a URL to discover scrapable elements"
                      : "Search to discover platform filters"}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Keyboard hints */}
          <div className="p-4 border-t border-white/5">
            <div className="flex items-center justify-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1">
                <Command className="w-3 h-3" />
                <span>D</span>
                <span className="text-slate-700">Discover</span>
              </span>
              <span className="flex items-center gap-1">
                <Command className="w-3 h-3" />
                <span>P</span>
                <span className="text-slate-700">Products</span>
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-hidden flex flex-col">
          {/* Header */}
          <header className="p-6 border-b border-white/5 bg-dark-950/60 backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white font-display">
                  {activeTab === "discover"
                    ? "Element Discovery"
                    : activeTab === "search"
                    ? "Product Results"
                    : "Image Gallery"}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {activeTab === "discover" && discoverData
                    ? `Analyzed: ${discoverData.metadata.title}`
                    : searchData
                    ? `${searchData.summary.total_products} products from ${platform}`
                    : "Start by entering a URL or search query in the sidebar"}
                </p>
              </div>
              {(discoverData || searchData) && (
                <button
                  onClick={() => {
                    setDiscoverData(null);
                    setSearchData(null);
                    setSelectedImages(new Set());
                  }}
                  className="btn-secondary flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Clear
                </button>
              )}
            </div>
          </header>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center h-full">
                <div className="relative mb-8">
                  {/* Outer ring */}
                  <div className="w-24 h-24 border-2 border-dark-800 rounded-full" />
                  {/* Spinning ring */}
                  <div className="absolute top-0 left-0 w-24 h-24 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                  {/* Inner pulsing dot */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-4 h-4 bg-primary-500 rounded-full animate-pulse shadow-glow-md" />
                  </div>
                  {/* Orbiting dots */}
                  <div className="absolute inset-0 orbit-1">
                    <div className="w-2 h-2 bg-accent-cyan rounded-full shadow-glow-sm" />
                </div>
                </div>
                <p className="text-xl text-white font-semibold font-display mb-3">
                  {activeTab === "discover"
                    ? "Analyzing Page Structure"
                    : "Extracting Products"}
                </p>
                <p className="text-sm text-slate-500 text-center max-w-md leading-relaxed">
                  {activeTab === "discover"
                    ? "Rendering JavaScript, parsing DOM, and extracting all scrapable elements..."
                    : "Navigating to platform, performing search, scrolling for lazy content..."}
                </p>
                <div className="mt-6 flex gap-3">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-2.5 h-2.5 bg-primary-500 rounded-full animate-bounce-soft"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
              </div>
            ) : activeTab === "discover" && discoverData ? (
              <div className="space-y-6 animate-fade-in">
                {/* Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {[
                    { label: "Links", value: discoverData.summary.total_links, icon: Link2 },
                    { label: "Images", value: discoverData.summary.total_images, icon: ImageIcon },
                    { label: "Headings", value: discoverData.summary.total_headings, icon: Type },
                    { label: "Buttons", value: discoverData.summary.total_buttons, icon: MousePointer },
                    { label: "Forms", value: discoverData.summary.total_forms, icon: Grid3X3 },
                  ].map((stat) => (
                    <div key={stat.label} className="stat-card group">
                      <div className="flex items-center justify-between mb-2">
                        <stat.icon className="w-5 h-5 text-slate-600 group-hover:text-primary-500 transition-colors" />
                      </div>
                      <span className="stat-value">{stat.value}</span>
                      <span className="stat-label">{stat.label}</span>
                    </div>
                  ))}
                </div>

                {/* Element Details */}
                {selectedElementType && (
                  <div className="glass-card rounded-2xl p-6 animate-slide-up">
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-3 font-display">
                      <div className="p-2 bg-primary-500/20 rounded-xl">
                      {getElementIcon(selectedElementType)}
                      </div>
                      <span className="capitalize">{selectedElementType}</span>
                      <span className="tag tag-primary">
                        {(() => {
                          const elements = discoverData.elements;
                          const key = selectedElementType as keyof ScrapedElements;
                          const data = elements[key];
                          return Array.isArray(data) ? data.length : data;
                        })()}
                        {" items"}
                      </span>
                    </h3>

                    <div className="max-h-96 overflow-y-auto space-y-2 pr-2">
                      {(() => {
                        const elements = discoverData.elements;
                        const key = selectedElementType as keyof ScrapedElements;
                        const data = elements[key];

                        if (!Array.isArray(data)) {
                          return (
                            <p className="text-slate-400">
                              Count: {data}
                            </p>
                          );
                        }

                        return data.slice(0, 50).map((item, idx) => (
                          <div
                            key={idx}
                            className="p-4 bg-dark-900/50 rounded-xl border border-white/5 hover:border-primary-500/20 transition-all group"
                          >
                            {selectedElementType === "images" && "src" in item ? (
                              <div className="flex items-center gap-4">
                                <img
                                  src={item.src}
                                  alt={item.alt}
                                  className="w-14 h-14 object-cover rounded-xl bg-dark-800"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='1.5'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5L5 21'/%3E%3C/svg%3E";
                                  }}
                                />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm text-slate-200 truncate">
                                    {item.alt || "No alt text"}
                                  </p>
                                  <p className="text-xs text-slate-500 truncate font-mono mt-1">
                                    {item.src}
                                  </p>
                                </div>
                              </div>
                            ) : selectedElementType === "links" && "href" in item && "text" in item ? (
                              <div className="flex items-center gap-3">
                                <Link2 className="w-4 h-4 text-accent-cyan shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm text-slate-200 truncate">
                                    {item.text || "[No text]"}
                                  </p>
                                  <a
                                    href={typeof item.href === "string" ? item.href : "#"}
            target="_blank"
            rel="noopener noreferrer"
                                    className="text-xs text-primary-400 hover:text-primary-300 hover:underline truncate block font-mono mt-1"
          >
                                    {typeof item.href === "string" ? item.href : "Invalid URL"}
          </a>
        </div>
                                <ExternalLink className="w-4 h-4 text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                              </div>
                            ) : (
                              <p className="text-sm text-slate-200">
                                {"text" in item ? String(item.text) : JSON.stringify(item)}
                              </p>
                            )}
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                )}
              </div>
            ) : (activeTab === "search" || activeTab === "images") && searchData ? (
              <div className="space-y-6 animate-fade-in">
                {activeTab === "search" ? (
                  /* Products Grid */
                  (() => {
                    const totalProducts = searchData.products.length;
                    const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE);
                    const startIndex = (productPage - 1) * ITEMS_PER_PAGE;
                    const endIndex = startIndex + ITEMS_PER_PAGE;
                    const currentProducts = searchData.products.slice(startIndex, endIndex);
                    
                    return (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-white font-display">
                          {searchData.summary.total_products} Products Found
                        </h3>
                        <p className="text-sm text-slate-500 mt-0.5">
                          Results for &ldquo;{searchData.query}&rdquo; on {searchData.platform}
                          {totalPages > 1 && (
                            <span className="ml-2 text-primary-400">
                              • Page {productPage} of {totalPages}
                            </span>
                          )}
                        </p>
                      </div>
                      {/* Pagination Controls - Top */}
                      {totalPages > 1 && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setProductPage(1)}
                            disabled={productPage === 1}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="First page"
                          >
                            <ChevronsLeft className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setProductPage(p => Math.max(1, p - 1))}
                            disabled={productPage === 1}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Previous page"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="px-4 py-2 text-sm font-medium text-slate-300 bg-dark-800/50 rounded-lg min-w-[100px] text-center">
                            {startIndex + 1}-{Math.min(endIndex, totalProducts)} of {totalProducts}
                          </span>
                          <button
                            onClick={() => setProductPage(p => Math.min(totalPages, p + 1))}
                            disabled={productPage === totalPages}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Next page"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setProductPage(totalPages)}
                            disabled={productPage === totalPages}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Last page"
                          >
                            <ChevronsRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5">
                      {currentProducts.map((product, idx) => (
                        <div
                          key={idx}
                          className="glass-card shine-effect rounded-2xl overflow-hidden flex flex-col group"
                        >
                          {product.image && (
                            <div className="aspect-square bg-gradient-to-br from-dark-900 to-dark-950 relative overflow-hidden">
                              <div className="absolute inset-0 bg-gradient-to-t from-dark-950/80 via-transparent to-transparent z-10" />
                              <img
                                src={product.image}
                                alt={product.title || "Product"}
                                className="w-full h-full object-contain p-6 group-hover:scale-105 transition-transform duration-500"
                                onError={(e) => {
                                  const target = e.target as HTMLImageElement;
                                  target.style.display = "none";
                                  const parent = target.parentElement;
                                  if (parent) {
                                    parent.innerHTML = '<div class="flex items-center justify-center h-full text-slate-700"><svg class="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" stroke-width="1.5"/><circle cx="8.5" cy="8.5" r="1.5" stroke-width="1.5"/><path d="M21 15l-5-5L5 21" stroke-width="1.5"/></svg></div>';
                                  }
                                }}
                              />
                            </div>
                          )}
                          <div className="p-5 flex-1 flex flex-col">
                            <h3 className="text-sm font-semibold text-white line-clamp-2 mb-3 min-h-[2.5rem] group-hover:text-primary-300 transition-colors">
                              {product.title || "No Title Available"}
                            </h3>
                            <div className="mt-auto space-y-4">
                              <div className="flex items-center justify-between">
                                <span className="text-xl font-bold gradient-text font-display">
                                  {product.price || "N/A"}
                                </span>
                                {product.rating && (
                                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/15 rounded-lg border border-amber-500/20">
                                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                    <span className="text-xs font-semibold text-amber-300">{product.rating}</span>
                                  </div>
                                )}
                              </div>
                              {product.link && (
                                <a
                                  href={product.link}
          target="_blank"
          rel="noopener noreferrer"
                                  className="flex items-center justify-center gap-2 w-full py-2.5 text-sm font-medium text-white bg-gradient-to-r from-primary-600 to-primary-500 rounded-xl hover:from-primary-500 hover:to-primary-400 transition-all shadow-lg shadow-primary-500/20 hover:shadow-xl hover:shadow-primary-500/30 group/btn"
                                >
                                  View Product
                                  <ExternalLink className="w-4 h-4 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {searchData.products.length === 0 && (
                      <div className="text-center py-16">
                        <div className="p-6 bg-dark-900/40 rounded-3xl inline-block mb-4 float-animation">
                          <ShoppingCart className="w-16 h-16 text-slate-700" />
                        </div>
                        <h3 className="text-xl font-semibold text-slate-300 mb-2 font-display">No Products Found</h3>
                        <p className="text-slate-500">Try a different search query or check your connection.</p>
                      </div>
                    )}
                    {/* Bottom Pagination */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-6 border-t border-white/5 mt-6">
                        <button
                          onClick={() => setProductPage(1)}
                          disabled={productPage === 1}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          title="First page"
                        >
                          <ChevronsLeft className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setProductPage(p => Math.max(1, p - 1))}
                          disabled={productPage === 1}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          title="Previous page"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        
                        {/* Page Numbers */}
                        <div className="flex items-center gap-1">
                          {Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter(page => {
                              // Show first, last, current, and adjacent pages
                              return page === 1 || page === totalPages || Math.abs(page - productPage) <= 1;
                            })
                            .map((page, idx, arr) => {
                              // Add ellipsis
                              const showEllipsisBefore = idx > 0 && page - arr[idx - 1] > 1;
                              return (
                                <div key={page} className="flex items-center gap-1">
                                  {showEllipsisBefore && (
                                    <span className="px-2 text-slate-600">...</span>
                                  )}
                                  <button
                                    onClick={() => setProductPage(page)}
                                    className={`min-w-[40px] h-10 rounded-xl text-sm font-medium transition-all ${
                                      productPage === page
                                        ? "bg-primary-500 text-white shadow-lg shadow-primary-500/30"
                                        : "bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700"
                                    }`}
                                  >
                                    {page}
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                        
                        <button
                          onClick={() => setProductPage(p => Math.min(totalPages, p + 1))}
                          disabled={productPage === totalPages}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          title="Next page"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setProductPage(totalPages)}
                          disabled={productPage === totalPages}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                          title="Last page"
                        >
                          <ChevronsRight className="w-5 h-5" />
                        </button>
                      </div>
                    )}
                  </>
                    );
                  })()
                ) : (
                  /* Image Gallery */
                  (() => {
                    const totalImages = searchData.all_images.length;
                    const totalImagePages = Math.ceil(totalImages / ITEMS_PER_PAGE);
                    const imageStartIndex = (imagePage - 1) * ITEMS_PER_PAGE;
                    const imageEndIndex = imageStartIndex + ITEMS_PER_PAGE;
                    const currentImages = searchData.all_images.slice(imageStartIndex, imageEndIndex);
                    
                    return (
                  <>
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-slate-400">
                          <span className="font-semibold text-primary-400">{selectedImages.size}</span> of {searchData.all_images.length} selected
                          {totalImagePages > 1 && (
                            <span className="ml-2 text-slate-500">
                              • Showing {imageStartIndex + 1}-{Math.min(imageEndIndex, totalImages)}
                        </span>
                          )}
                        </span>
                        <div className="flex gap-2">
                        <button
                          onClick={selectAllImages}
                            className="text-sm text-primary-400 hover:text-primary-300 font-medium px-3 py-1.5 rounded-lg hover:bg-primary-500/10 transition-colors"
                        >
                          Select All
                        </button>
                        <button
                          onClick={clearImageSelection}
                            className="text-sm text-slate-500 hover:text-slate-300 px-3 py-1.5 rounded-lg hover:bg-dark-800 transition-colors"
                        >
                          Clear
                        </button>
                      </div>
                      </div>
                      {/* Image Pagination Controls - Top */}
                      {totalImagePages > 1 && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setImagePage(1)}
                            disabled={imagePage === 1}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="First page"
                          >
                            <ChevronsLeft className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setImagePage(p => Math.max(1, p - 1))}
                            disabled={imagePage === 1}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Previous page"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <span className="px-4 py-2 text-sm font-medium text-slate-300 bg-dark-800/50 rounded-lg">
                            Page {imagePage} of {totalImagePages}
                          </span>
                          <button
                            onClick={() => setImagePage(p => Math.min(totalImagePages, p + 1))}
                            disabled={imagePage === totalImagePages}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Next page"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setImagePage(totalImagePages)}
                            disabled={imagePage === totalImagePages}
                            className="p-2 rounded-lg bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Last page"
                          >
                            <ChevronsRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                      {currentImages.map((src, idx) => (
                        <div
                          key={imageStartIndex + idx}
                          onClick={() => toggleImageSelection(src)}
                          className={`image-card aspect-square cursor-pointer border-2 ${
                            selectedImages.has(src)
                              ? "border-primary-500 shadow-glow-sm"
                              : "border-transparent hover:border-slate-700"
                          }`}
                        >
                          <img
                            src={src}
                            alt={`Image ${imageStartIndex + idx + 1}`}
                            className="w-full h-full object-cover rounded-xl bg-dark-900"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%234b5563' stroke-width='1'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5L5 21'/%3E%3C/svg%3E";
                            }}
          />
                          {selectedImages.has(src) && (
                            <div className="absolute top-2.5 right-2.5 p-1.5 bg-primary-500 rounded-full shadow-lg shadow-primary-500/30">
                              <CheckCircle2 className="w-4 h-4 text-white" />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {/* Bottom Image Pagination */}
                    {totalImagePages > 1 && (
                      <div className="flex items-center justify-center gap-2 pt-6 border-t border-white/5 mt-6">
                        <button
                          onClick={() => setImagePage(1)}
                          disabled={imagePage === 1}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                        >
                          <ChevronsLeft className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setImagePage(p => Math.max(1, p - 1))}
                          disabled={imagePage === 1}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        
                        {/* Page Numbers */}
                        <div className="flex items-center gap-1">
                          {Array.from({ length: totalImagePages }, (_, i) => i + 1)
                            .filter(page => page === 1 || page === totalImagePages || Math.abs(page - imagePage) <= 1)
                            .map((page, idx, arr) => {
                              const showEllipsisBefore = idx > 0 && page - arr[idx - 1] > 1;
                              return (
                                <div key={page} className="flex items-center gap-1">
                                  {showEllipsisBefore && (
                                    <span className="px-2 text-slate-600">...</span>
                                  )}
                                  <button
                                    onClick={() => setImagePage(page)}
                                    className={`min-w-[40px] h-10 rounded-xl text-sm font-medium transition-all ${
                                      imagePage === page
                                        ? "bg-primary-500 text-white shadow-lg shadow-primary-500/30"
                                        : "bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700"
                                    }`}
                                  >
                                    {page}
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                        
                        <button
                          onClick={() => setImagePage(p => Math.min(totalImagePages, p + 1))}
                          disabled={imagePage === totalImagePages}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setImagePage(totalImagePages)}
                          disabled={imagePage === totalImagePages}
                          className="p-2.5 rounded-xl bg-dark-800/50 text-slate-400 hover:text-white hover:bg-dark-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                        >
                          <ChevronsRight className="w-5 h-5" />
                        </button>
                      </div>
                    )}
                  </>
                    );
                  })()
                )}
              </div>
            ) : (
              /* Empty State */
              <div className="flex flex-col items-center justify-center h-full">
                <div className="relative mb-8">
                  {/* Main icon */}
                  <div className="p-8 bg-dark-900/50 rounded-3xl float-animation">
                    {activeTab === "discover" ? (
                      <Code2 className="w-20 h-20 text-slate-700" />
                    ) : (
                      <ImagePlus className="w-20 h-20 text-slate-700" />
                    )}
                </div>
                  {/* Decorative elements */}
                  <div className="absolute -top-2 -right-2 p-2 bg-primary-500/20 rounded-xl">
                    <Cpu className="w-5 h-5 text-primary-500" />
                  </div>
                  <div className="absolute -bottom-2 -left-2 p-2 bg-accent-cyan/20 rounded-xl">
                    <Database className="w-5 h-5 text-accent-cyan" />
                  </div>
                </div>
                <h3 className="text-2xl font-bold text-slate-200 mb-3 font-display">
                  Ready to Extract
                </h3>
                <p className="text-slate-500 text-center max-w-md mb-8 leading-relaxed">
                  {activeTab === "discover"
                    ? "Enter any URL to discover and extract HTML elements, links, images, and structured data."
                    : "Select a platform and search query to extract product data, prices, and images."}
                </p>
                <div className="flex items-center gap-6 text-sm">
                  {[
                    { icon: Zap, text: "JS Rendering" },
                    { icon: Layers, text: "Lazy Loading" },
                    { icon: Download, text: "Bulk Export" },
                  ].map((feature) => (
                    <div key={feature.text} className="flex items-center gap-2 text-slate-600">
                      <feature.icon className="w-4 h-4 text-primary-500/70" />
                      <span>{feature.text}</span>
                  </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Right Sidebar - Export Options */}
        <aside className="w-72 border-l border-white/5 bg-dark-950/80 backdrop-blur-2xl flex flex-col">
          <div className="p-6 border-b border-white/5">
            <h2 className="text-lg font-semibold text-white flex items-center gap-3 font-display">
              <div className="p-2 bg-primary-500/20 rounded-xl">
                <Download className="w-5 h-5 text-primary-400" />
              </div>
              Export
            </h2>
          </div>

          <div className="p-4 space-y-3">
            <button
              onClick={handleExportJSON}
              disabled={!discoverData && !searchData}
              className="export-card w-full text-left"
            >
              <div className="icon-wrapper bg-amber-500/15">
                <FileJson className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">Export JSON</p>
                <p className="text-xs text-slate-500 mt-0.5">Full data structure</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-600 ml-auto" />
            </button>

            <button
              onClick={handleExportCSV}
              disabled={!searchData?.products?.length}
              className="export-card w-full text-left"
            >
              <div className="icon-wrapper bg-primary-500/15">
                <FileSpreadsheet className="w-5 h-5 text-primary-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">Export CSV</p>
                <p className="text-xs text-slate-500 mt-0.5">Products table</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-600 ml-auto" />
            </button>

            <button
              onClick={handleDownloadImages}
              disabled={!searchData?.all_images?.length}
              className="export-card w-full text-left"
            >
              <div className="icon-wrapper bg-accent-violet/15">
                <FolderArchive className="w-5 h-5 text-accent-violet" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-200">Download Images</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedImages.size > 0
                    ? `${selectedImages.size} selected`
                    : searchData?.all_images?.length
                    ? `${searchData.all_images.length} available`
                    : "ZIP archive"}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-600 ml-auto" />
            </button>
          </div>

          {/* Stats Summary */}
          {(discoverData || searchData) && (
            <div className="mt-auto p-4 border-t border-white/5">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Session Stats</h3>
              <div className="space-y-3">
                {discoverData && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Total Elements</span>
                      <span className="text-slate-200 font-semibold">
                        {Object.values(discoverData.summary).reduce((a, b) => a + b, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Source</span>
                      <span className="text-primary-400 truncate ml-2 max-w-[140px] font-mono text-xs">
                        {new URL(discoverData.url).hostname}
                      </span>
                    </div>
                  </>
                )}
                {searchData && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Products</span>
                      <span className="text-slate-200 font-semibold">
                        {searchData.summary.total_products}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Images</span>
                      <span className="text-slate-200 font-semibold">
                        {searchData.summary.total_images}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">Filters</span>
                      <span className="text-slate-200 font-semibold">
                        {searchData.summary.total_filters}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Version footer */}
          <div className="p-4 border-t border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>DataHarvest v1.0</span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-primary-500 rounded-full animate-pulse" />
                Ready
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
