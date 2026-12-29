import { getTestById } from "@/data/mockTests";

const STORAGE_KEY = "examai_custom_tests";

export function getCustomTests() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomTest(testObj) {
  if (typeof window === "undefined") return;
  const existing = getCustomTests().filter((t) => t.id !== testObj.id);
  // Keep latest 15 generated sprints so localStorage stays lightweight
  const updated = [testObj, ...existing].slice(0, 15);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function findTestByIdClient(id) {
  const staticTest = getTestById(id);
  if (staticTest) return staticTest;

  const customTests = getCustomTests();
  return customTests.find((t) => t.id === id) || null;
}