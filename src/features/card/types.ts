/** What public_card (migration 173) returns for a card link; fields without a value are left out. */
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
  cancelled: boolean;
  terms?: string;
}

export interface PublicCard {
  kind: 'membership' | 'loyalty';
  salon: { name: string; branch_name?: string; logo_path?: string; phone?: string };
  language?: string;
  currency: string;
  today: string;
  customer: { name: string; number: number };
  membership?: CardMembership;
  stamps?: { have: number; needed: number; reward: 'free' | 'percent_off'; reward_bps?: number };
  points?: { have: number; reward_points: number; reward_minor: number };
  gift_card_minor?: number;
}

/** A link replaced by "New Card Link", or whose customer is gone. */
export interface GoneCard {
  gone: true;
}

export type CardAnswer = PublicCard | GoneCard | null;

export const isGone = (c: CardAnswer): c is GoneCard => !!c && 'gone' in c && c.gone === true;
