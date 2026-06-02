# Sprint 3 — Excel, Word & Image Ingestion
**Duration:** 2 Weeks  
**Sprint Goal:** Extend the ingestion pipeline to support Excel/CSV spreadsheets, Word documents (.docx), and images (PNG, JPG, TIFF) with OCR, completing full multi-format support.

---

## Sprint Overview

Building on Sprint 2's pipeline architecture, this sprint adds parsers for the remaining file types. Each parser must integrate cleanly into the existing `DocumentService` dispatcher pattern and produce the same `List[Chunk]` output that the chunker and storage layer already consume.

---

## User Stories

### US-201 — Excel & CSV Ingestion
**As a** user  
**I want** to upload Excel spreadsheets and CSV files and have their content indexed  
**So that** I can query data stored in tabular format

**Acceptance Criteria:**
- [ ] Supported extensions: `.xlsx`, `.xls`, `.csv`
- [ ] Excel: uses `openpyxl` to iterate sheets; extracts each row as a text representation
- [ ] CSV: uses `pandas` read with auto-dialect detection
- [ ] Sheet name included in chunk metadata: `{ "sheet": "Q3 Revenue" }`
- [ ] Row range included in metadata: `{ "rows": "1-50" }` (per chunk)
- [ ] Headers preserved and prepended to each row group chunk:
  ```
  Columns: Date, Revenue, Region
  2026-01-01 | 120000 | North
  2026-01-02 | 95000  | South
  ...
  ```
- [ ] Empty sheets / empty CSV: logged as warning, skipped (not failed)
- [ ] Max rows per chunk: 50 rows (configurable via `EXCEL_ROWS_PER_CHUNK` env var)

---

### US-202 — Word Document (.docx) Ingestion
**As a** user  
**I want** to upload Word documents and have their paragraphs and tables indexed  
**So that** I can retrieve content from business documents

**Acceptance Criteria:**
- [ ] Supported extensions: `.docx`
- [ ] Uses `python-docx` library
- [ ] Extracts: paragraphs, heading levels, table cells
- [ ] Heading text prepended to subsequent paragraph chunks for context:
  ```
  [Section: Executive Summary]
  This report covers Q3 2026 performance...
  ```
- [ ] Table cells extracted as pipe-delimited text:
  ```
  | Product | Q1 | Q2 | Q3 |
  | Widget A | 100 | 120 | 115 |
  ```
- [ ] Preserves paragraph index in metadata: `{ "paragraph_index": 12 }`
- [ ] Handles `.doc` files: returns `422` with message to convert to `.docx` first
- [ ] Password-protected `.docx`: returns `422`

---

### US-203 — Image Ingestion with OCR
**As a** user  
**I want** to upload images (screenshots, scanned documents) and have their text indexed  
**So that** I can retrieve information from image-based documents

**Acceptance Criteria:**
- [ ] Supported extensions: `.png`, `.jpg`, `.jpeg`, `.tiff`, `.bmp`, `.webp`
- [ ] Uses `Pillow` for image loading and preprocessing
- [ ] Preprocessing pipeline before OCR:
  1. Convert to grayscale
  2. Resize if width > 4000px (scale to 2000px, maintain aspect ratio)
  3. Apply contrast enhancement (factor 2.0)
  4. Apply sharpening filter
- [ ] Runs `pytesseract.image_to_string` with `lang='eng'`
- [ ] If extracted text < 50 characters: marks document as `indexed` but with warning in metadata
- [ ] Language configurable via `OCR_LANGUAGE` env var (default: `eng`)
- [ ] Page metadata: `{ "page": 1 }` (images are always single-page)

---

### US-204 — Parser Dispatcher Pattern
**As a** developer  
**I want** the ingestion service to automatically select the correct parser by file type  
**So that** adding new parsers requires minimal changes

**Acceptance Criteria:**
- [ ] `ParserFactory` class with `get_parser(file_type: str) -> BaseParser` method
- [ ] `BaseParser` abstract class defines: `async def extract(file_bytes: bytes, filename: str) -> List[RawChunk]`
- [ ] Concrete implementations: `PDFParser`, `TextParser`, `ExcelParser`, `WordParser`, `ImageParser`
- [ ] Unknown file type raises `UnsupportedFileTypeError` → API returns `415 Unsupported Media Type`
- [ ] Each parser logs extraction metrics: `file_size`, `pages_or_sheets`, `raw_text_length`, `duration_ms`

---

### US-205 — Batch Upload Endpoint
**As a** user  
**I want** to upload multiple files in a single API request  
**So that** I can index an entire folder of documents efficiently

**Acceptance Criteria:**
- [ ] `POST /api/v1/documents/upload/batch` accepts up to 10 files
- [ ] Each file processed independently (one failure does not block others)
- [ ] Returns array of per-file results:
  ```json
  {
    "results": [
      { "filename": "report.pdf", "document_id": "uuid", "status": "pending" },
      { "filename": "data.xlsx", "document_id": "uuid", "status": "pending" },
      { "filename": "bad.exe",   "document_id": null,   "status": "rejected",
        "error": "Unsupported file type" }
    ]
  }
  ```
- [ ] All accepted files queued for async processing
- [ ] Returns `207 Multi-Status`

---

### US-206 — File Type Detection (Magic Bytes)
**As a** system  
**I want** file type detection based on file content, not just extension  
**So that** malicious files with wrong extensions are rejected

**Acceptance Criteria:**
- [ ] Uses `python-magic` to detect MIME type from file bytes
- [ ] Validates that detected MIME type matches declared extension
- [ ] Mismatch: returns `415` with detail message
- [ ] Falls back to extension detection if libmagic unavailable (log warning)

---

### US-207 — Document List Endpoint
**As a** user  
**I want** to list all my uploaded documents with filtering and pagination  
**So that** I can browse and manage my document library

**Acceptance Criteria:**
- [ ] `GET /api/v1/documents` with query params:
  - `page` (default: 1), `page_size` (default: 20, max: 100)
  - `status` filter: `pending | processing | indexed | failed`
  - `collection_id` filter
  - `file_type` filter
  - `sort_by`: `created_at` (default, desc), `filename`, `file_size`
- [ ] Response includes: `total`, `page`, `page_size`, `items[]`
- [ ] Items include: `id`, `filename`, `file_type`, `status`, `chunk_count`, `file_size`, `created_at`

---

## Technical Tasks

| ID | Task | Owner | Estimate |
|----|------|-------|----------|
| T-301 | Create `BaseParser` abstract class | Backend | 2h |
| T-302 | Create `ParserFactory` dispatcher | Backend | 2h |
| T-303 | Implement `ExcelParser` with `openpyxl` | Backend | 5h |
| T-304 | Implement CSV support in `ExcelParser` | Backend | 2h |
| T-305 | Implement `WordParser` with `python-docx` | Backend | 5h |
| T-306 | Implement `ImageParser` with Pillow + Tesseract | Backend | 4h |
| T-307 | Implement image preprocessing pipeline | Backend | 3h |
| T-308 | Implement `python-magic` MIME validation | Backend | 2h |
| T-309 | Implement batch upload endpoint | Backend | 4h |
| T-310 | Implement `GET /documents` list endpoint | Backend | 4h |
| T-311 | Add `openpyxl`, `pandas`, `python-docx`, `python-magic` to requirements | Backend | 1h |
| T-312 | Add `libmagic1` to Dockerfile | DevOps | 1h |
| T-313 | Write unit tests: Excel parser | QA | 3h |
| T-314 | Write unit tests: Word parser | QA | 3h |
| T-315 | Write unit tests: Image OCR parser | QA | 3h |
| T-316 | Write integration test: batch upload | QA | 3h |
| T-317 | Test with real-world sample files (10+ docs) | QA | 4h |

---

## Sample Test Files Matrix

| File | Expected Chunks | Edge Case |
|------|----------------|-----------|
| `simple.pdf` | ~10 | Normal case |
| `scanned.pdf` | ~5 | OCR fallback |
| `report.docx` | ~20 | Tables + headings |
| `data.xlsx` (3 sheets) | ~15 | Multi-sheet |
| `large.xlsx` (1000 rows) | ~20 | Chunked rows |
| `screenshot.png` | ~3 | Image OCR |
| `empty.txt` | 0 (failed) | Empty file |
| `virus.exe.pdf` | rejected | MIME mismatch |

---

## Key Dependencies Added

```
openpyxl>=3.1.0
pandas>=2.0.0
python-docx>=1.1.0
python-magic>=0.4.27
Pillow>=10.0.0
```

---

## Definition of Done

- [ ] All 5 parsers implemented and dispatched via `ParserFactory`
- [ ] Batch upload endpoint works correctly
- [ ] Document list endpoint supports filtering and pagination
- [ ] MIME type validation in place
- [ ] Unit tests for all parsers pass
- [ ] Integration test with 10+ sample files in different formats passes
- [ ] Code coverage ≥ 80% for parser module

---

## Sprint Velocity

**Story Points Total:** 29  
**Team Capacity:** 2 backend devs + 1 QA  
**Sprint Review Date:** End of Week 6
