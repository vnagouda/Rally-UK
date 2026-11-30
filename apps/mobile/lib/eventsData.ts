export interface SportEvent {
  id: number;
  name: string;
  sport: string;
  format: string;
  date: string;
  venue: string;
  fee: number;
  spotsLeft: number;
  description: string;
}

export const EVENTS: SportEvent[] = [
  { id: 1, name: "WRFC Badminton Tournament", sport: "Badminton", format: "Knockout", date: "Sat 9 Aug · 09:00", venue: "Wimbledon Racquets & Fitness Club", fee: 15, spotsLeft: 6, description: "A one-day knockout cup for badminton singles and doubles. Turn up and play through the bracket." },
  { id: 2, name: "London Badminton Open", sport: "Badminton", format: "League", date: "Sun 17 Aug · 10:00", venue: "Wimbledon Racquets & Fitness Club", fee: 20, spotsLeft: 3, description: "A round-robin badminton league over one afternoon — matches for all graded levels." },
  { id: 3, name: "SW19 Social Doubles Mixer", sport: "Badminton", format: "Social", date: "Sat 23 Aug · 12:00", venue: "Wimbledon Racquets & Fitness Club", fee: 12, spotsLeft: 8, description: "Fast-paced social badminton doubles mixer with rotating pairs." },
  { id: 4, name: "WRFC Graded Doubles Social", sport: "Badminton", format: "Social", date: "Sun 31 Aug · 09:00", venue: "Wimbledon Racquets & Fitness Club", fee: 12, spotsLeft: 4, description: "A relaxed graded doubles session — rotating partners, all games count toward the table." },
  { id: 5, name: "South West London Badminton League", sport: "Badminton", format: "League", date: "Sat 6 Sep · 14:00", venue: "Wimbledon Racquets & Fitness Club", fee: 18, spotsLeft: 5, description: "A six-week club badminton league. Register individually or enter with your partner." },
];

export const isFull = (e: SportEvent) => e.spotsLeft <= 0;
export const eventSpotsLabel = (e: SportEvent) =>
  isFull(e) ? "Full" : `${e.spotsLeft} spots left`;
