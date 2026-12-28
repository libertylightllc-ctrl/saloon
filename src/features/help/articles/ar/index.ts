/** Every help article in Arabic, by article id. */
import type { HelpTexts } from '../../model';
import { AR_START } from './start';
import { AR_BALANCES } from './balances';
import { AR_IMPORT } from './import';
import { AR_STAFF } from './staff';
import { AR_SERVICES } from './services';
import { AR_BOOKINGS } from './bookings';
import { AR_RULES } from './bookingRules';
import { AR_GROUPS } from './groupBookings';
import { AR_FLAGS } from './flagsPolicy';
import { AR_REMIND } from './remindMe';
import { AR_PETS } from './pets';
import { AR_PET_CARE } from './petCare';
import { AR_SALES } from './sales';
import { AR_CUSTOMERS } from './customers';
import { AR_PREPAID } from './prepaid';
import { AR_MONEY } from './money';
import { AR_STOCK } from './stock';
import { AR_PAY } from './pay';
import { AR_REPORTS } from './reports';
import { AR_PLAN } from './plan';

export const AR_TEXTS: HelpTexts = {
  ...AR_START,
  ...AR_IMPORT,
  ...AR_BALANCES,
  ...AR_STAFF,
  ...AR_SERVICES,
  ...AR_BOOKINGS,
  ...AR_RULES,
  ...AR_GROUPS,
  ...AR_FLAGS,
  ...AR_REMIND,
  ...AR_PETS,
  ...AR_PET_CARE,
  ...AR_SALES,
  ...AR_CUSTOMERS,
  ...AR_PREPAID,
  ...AR_MONEY,
  ...AR_STOCK,
  ...AR_PAY,
  ...AR_REPORTS,
  ...AR_PLAN,
};
