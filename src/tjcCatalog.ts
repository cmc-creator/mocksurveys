import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface TjcChapterPage {
  pageNumber: number;
  text: string;
}

export interface TjcChapter {
  id: string;
  name: string;
  importedAt: string;
  pages: TjcChapterPage[];
}

const databaseName = "readyrounds.tjc-chapters";
const databaseVersion = 1;
const chapterStoreName = "chapters";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    throw new Error("This browser does not support local chapter storage.");
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(chapterStoreName)) {
        request.result.createObjectStore(chapterStoreName, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local chapter storage."));
    request.onblocked = () => reject(new Error("Local chapter storage is blocked by another open ReadyRounds tab."));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local chapter storage failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local chapter storage was interrupted."));
  });
}

export async function listTjcChapters(): Promise<TjcChapter[]> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(chapterStoreName, "readonly");
    const request = transaction.objectStore(chapterStoreName).getAll();
    let chapters: TjcChapter[] = [];
    request.onsuccess = () => {
      chapters = (request.result as TjcChapter[]).sort((left, right) => left.name.localeCompare(right.name));
    };
    await transactionComplete(transaction);
    return chapters;
  } finally {
    database.close();
  }
}

export async function saveTjcChapter(chapter: TjcChapter): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(chapterStoreName, "readwrite");
    transaction.objectStore(chapterStoreName).put(chapter);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function deleteTjcChapter(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(chapterStoreName, "readwrite");
    transaction.objectStore(chapterStoreName).delete(id);
    await transactionComplete(transaction);
  } finally {
    database.close();
  }
}

export async function extractTjcChapter(file: File): Promise<TjcChapter> {
  if (file.type !== "application/pdf" && !file.name.toLocaleLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a PDF file.");
  }

  const loadingTask = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  try {
    const pages: TjcChapterPage[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "")
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/ *\n */g, "\n")
        .trim();
      if (text) pages.push({ pageNumber, text });
      page.cleanup();
    }

    if (pages.length === 0) {
      throw new Error("No selectable text was found in this PDF.");
    }

    return {
      id: file.name.trim().toLocaleLowerCase(),
      name: file.name.replace(/\.pdf$/i, ""),
      importedAt: new Date().toISOString(),
      pages,
    };
  } finally {
    await loadingTask.destroy();
  }
}
