/** Every help article in Hindi, by article id. */
import type { HelpTexts } from '../../model';
import { HI_START } from './start';
import { HI_BALANCES } from './balances';
import { HI_IMPORT } from './import';
import { HI_STAFF } from './staff';
import { HI_SERVICES } from './services';
import { HI_BOOKINGS } from './bookings';
import { HI_RULES } from './bookingRules';
import { HI_GROUPS } from './groupBookings';
import { HI_FLAGS } from './flagsPolicy';
import { HI_REMIND } from './remindMe';
import { HI_PETS } from './pets';
import { HI_PET_CARE } from './petCare';
import { HI_SALES } from './sales';
import { HI_CUSTOMERS } from './customers';
import { HI_PREPAID } from './prepaid';
import { HI_MONEY } from './money';
import { HI_STOCK } from './stock';
import { HI_PAY } from './pay';
import { HI_REPORTS } from './reports';
import { HI_PLAN } from './plan';

export const HI_TEXTS: HelpTexts = {
  ...HI_START,
  ...HI_IMPORT,
  ...HI_BALANCES,
  ...HI_STAFF,
  ...HI_SERVICES,
  ...HI_BOOKINGS,
  ...HI_RULES,
  ...HI_GROUPS,
  ...HI_FLAGS,
  ...HI_REMIND,
  ...HI_PETS,
  ...HI_PET_CARE,
  ...HI_SALES,
  ...HI_CUSTOMERS,
  ...HI_PREPAID,
  ...HI_MONEY,
  ...HI_STOCK,
  ...HI_PAY,
  ...HI_REPORTS,
  ...HI_PLAN,
};
