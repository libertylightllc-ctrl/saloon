/** Every help article in Urdu, by article id. */
import type { HelpTexts } from '../../model';
import { UR_START } from './start';
import { UR_BALANCES } from './balances';
import { UR_IMPORT } from './import';
import { UR_STAFF } from './staff';
import { UR_SERVICES } from './services';
import { UR_BOOKINGS } from './bookings';
import { UR_RULES } from './bookingRules';
import { UR_GROUPS } from './groupBookings';
import { UR_FLAGS } from './flagsPolicy';
import { UR_REMIND } from './remindMe';
import { UR_PETS } from './pets';
import { UR_PET_CARE } from './petCare';
import { UR_SALES } from './sales';
import { UR_CUSTOMERS } from './customers';
import { UR_PREPAID } from './prepaid';
import { UR_MONEY } from './money';
import { UR_STOCK } from './stock';
import { UR_PAY } from './pay';
import { UR_REPORTS } from './reports';
import { UR_PLAN } from './plan';

export const UR_TEXTS: HelpTexts = {
  ...UR_START,
  ...UR_IMPORT,
  ...UR_BALANCES,
  ...UR_STAFF,
  ...UR_SERVICES,
  ...UR_BOOKINGS,
  ...UR_RULES,
  ...UR_GROUPS,
  ...UR_FLAGS,
  ...UR_REMIND,
  ...UR_PETS,
  ...UR_PET_CARE,
  ...UR_SALES,
  ...UR_CUSTOMERS,
  ...UR_PREPAID,
  ...UR_MONEY,
  ...UR_STOCK,
  ...UR_PAY,
  ...UR_REPORTS,
  ...UR_PLAN,
};
