import { Allowed } from '@/features/auth/Allowed';
import { GiftCardsScreen } from '@/features/giftCards/GiftCardsScreen';
import { LockArea } from '@/features/plan/PlanLock';

/** Gift Cards (Release 3.1): everyone who sells. Not under /settings, whose pages are the owner's alone. */
export default function GiftCardsRoute() {
  return (
    <Allowed cap="sell">
      <LockArea feature="gift_cards">
        <GiftCardsScreen />
      </LockArea>
    </Allowed>
  );
}
