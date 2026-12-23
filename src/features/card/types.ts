/** What public_card (migration 188) returns for a card link; fields without a value are left out. */
export type MemberState = 'active' | 'due_soon' | 'grace' | 'paused' | 'held' | 'cancelled';

export interface CardMembership {
  name: string;
  benefit: 'visits' | 'unlimited' | 'percent_off';
  starts_on: string;
  state: MemberState;
  held_until?: string;
  visits_per_month?: number;
  visits_left?: number;
  percent_bps?: number;
  due_on?: string;
  price_minor?: number;
  cancelled: boolean;
  terms?: string;
}

export interface CardPackage {
  name: string;
  valid_until?: string;
  terms?: string;
  /** Someone else's, shared with this customer. */
  shared: boolean;
  items: { name: string; sessions: number; left: number }[];
}

export interface PublicCard {
  kind: 'membership' | 'package' | 'loyalty';
  salon: { name: string; branch_name?: string; logo_path?: string; phone?: string };
  language?: string;
  currency: string;
  today: string;
  customer: { name: string; number: number };
  /** Every membership running, the active one first. */
  memberships?: CardMembership[];
  packages?: CardPackage[];
  stamps?: { have: number; needed: number; reward: 'free' | 'percent_off'; reward_bps?: number };
  points?: { have: number; min?: number; reward_points: number; reward_minor: number };
  gift_card_minor?: number;
}

/** A link replaced by "New Card Link", or whose customer is gone. */
export interface GoneCard {
  gone: true;
}

export type CardAnswer = PublicCard | GoneCard | null;

export const isGone = (c: CardAnswer): c is GoneCard => !!c && 'gone' in c && c.gone === true;
