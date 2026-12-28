/** Every help article in Spanish, by article id. */
import type { HelpTexts } from '../../model';
import { ES_START } from './start';
import { ES_BALANCES } from './balances';
import { ES_IMPORT } from './import';
import { ES_STAFF } from './staff';
import { ES_SERVICES } from './services';
import { ES_BOOKINGS } from './bookings';
import { ES_RULES } from './bookingRules';
import { ES_GROUPS } from './groupBookings';
import { ES_FLAGS } from './flagsPolicy';
import { ES_REMIND } from './remindMe';
import { ES_PETS } from './pets';
import { ES_PET_CARE } from './petCare';
import { ES_SALES } from './sales';
import { ES_CUSTOMERS } from './customers';
import { ES_PREPAID } from './prepaid';
import { ES_MONEY } from './money';
import { ES_STOCK } from './stock';
import { ES_PAY } from './pay';
import { ES_REPORTS } from './reports';
import { ES_PLAN } from './plan';

export const ES_TEXTS: HelpTexts = {
  ...ES_START,
  ...ES_IMPORT,
  ...ES_BALANCES,
  ...ES_STAFF,
  ...ES_SERVICES,
  ...ES_BOOKINGS,
  ...ES_RULES,
  ...ES_GROUPS,
  ...ES_FLAGS,
  ...ES_REMIND,
  ...ES_PETS,
  ...ES_PET_CARE,
  ...ES_SALES,
  ...ES_CUSTOMERS,
  ...ES_PREPAID,
  ...ES_MONEY,
  ...ES_STOCK,
  ...ES_PAY,
  ...ES_REPORTS,
  ...ES_PLAN,
};
