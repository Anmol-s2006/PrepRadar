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
  const updated = [testObj, ...existing].slice(0, 30);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

export function deleteCustomTest(id) {
  if (typeof window === "undefined") return [];
  const updated = getCustomTests().filter((t) => t.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  localStorage.removeItem(`examai_attempt_${id}`);
  return updated;
}

export function findTestByIdClient(id) {
  const staticTest = getTestById(id);
  if (staticTest) return staticTest;

  const customTests = getCustomTests();
  return customTests.find((t) => t.id === id) || null;
}

export function hasAttemptedTest(testId) {
  if (typeof window === "undefined") return false;
  return Boolean(localStorage.getItem(`examai_attempt_${testId}`));
}