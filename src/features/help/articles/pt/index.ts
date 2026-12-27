/** Every help article in Portuguese (Brazil), by article id. */
import type { HelpTexts } from '../../model';
import { PT_START } from './start';
import { PT_BALANCES } from './balances';
import { PT_IMPORT } from './import';
import { PT_STAFF } from './staff';
import { PT_SERVICES } from './services';
import { PT_BOOKINGS } from './bookings';
import { PT_RULES } from './bookingRules';
import { PT_GROUPS } from './groupBookings';
import { PT_FLAGS } from './flagsPolicy';
import { PT_REMIND } from './remindMe';
import { PT_PETS } from './pets';
import { PT_PET_CARE } from './petCare';
import { PT_SALES } from './sales';
import { PT_CUSTOMERS } from './customers';
import { PT_PREPAID } from './prepaid';
import { PT_MONEY } from './money';
import { PT_STOCK } from './stock';
import { PT_PAY } from './pay';
import { PT_REPORTS } from './reports';
import { PT_PLAN } from './plan';

export const PT_TEXTS: HelpTexts = {
  ...PT_START,
  ...PT_IMPORT,
  ...PT_BALANCES,
  ...PT_STAFF,
  ...PT_SERVICES,
  ...PT_BOOKINGS,
  ...PT_RULES,
  ...PT_GROUPS,
  ...PT_FLAGS,
  ...PT_REMIND,
  ...PT_PETS,
  ...PT_PET_CARE,
  ...PT_SALES,
  ...PT_CUSTOMERS,
  ...PT_PREPAID,
  ...PT_MONEY,
  ...PT_STOCK,
  ...PT_PAY,
  ...PT_REPORTS,
  ...PT_PLAN,
};
