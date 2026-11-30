export const VENUE = {
  name: "Hackney Marshes — Pitch Complex",
  address: "Homerton Rd, London E9 5PY",
  rating: "4.8",
  reviews: "128 reviews",
};

export interface Facility {
  id: string;
  name: string;
  detail: string;
  price: number;
}

export const FACILITIES: Record<string, Facility> = {
  a: { id: "a", name: "5-a-side Pitch A", detail: "3G turf · outdoor", price: 45 },
  b: { id: "b", name: "5-a-side Pitch B", detail: "3G turf · outdoor", price: 45 },
  c: { id: "c", name: "Indoor Court 1", detail: "Hardwood · indoor", price: 38 },
};

export const TIMES = [
  "08:00", "09:00", "10:00", "11:00", "14:00",
  "15:00", "16:00", "18:00", "19:00", "20:00",
];

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function getDates(): { label: string; day: number }[] {
  const out: { label: string; day: number }[] = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    out.push({ label: DOW[d.getDay()], day: d.getDate() });
  }
  return out;
}

// Demo availability until the API exists
export const isBooked = (dateIdx: number, timeIdx: number) =>
  (dateIdx + timeIdx) % 4 === 0;
