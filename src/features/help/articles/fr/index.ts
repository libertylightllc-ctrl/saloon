/** Every help article in French, by article id. */
import type { HelpTexts } from '../../model';
import { FR_START } from './start';
import { FR_BALANCES } from './balances';
import { FR_IMPORT } from './import';
import { FR_STAFF } from './staff';
import { FR_SERVICES } from './services';
import { FR_BOOKINGS } from './bookings';
import { FR_RULES } from './bookingRules';
import { FR_GROUPS } from './groupBookings';
import { FR_FLAGS } from './flagsPolicy';
import { FR_REMIND } from './remindMe';
import { FR_PETS } from './pets';
import { FR_PET_CARE } from './petCare';
import { FR_SALES } from './sales';
import { FR_CUSTOMERS } from './customers';
import { FR_PREPAID } from './prepaid';
import { FR_MONEY } from './money';
import { FR_STOCK } from './stock';
import { FR_PAY } from './pay';
import { FR_REPORTS } from './reports';
import { FR_PLAN } from './plan';

export const FR_TEXTS: HelpTexts = {
  ...FR_START,
  ...FR_IMPORT,
  ...FR_BALANCES,
  ...FR_STAFF,
  ...FR_SERVICES,
  ...FR_BOOKINGS,
  ...FR_RULES,
  ...FR_GROUPS,
  ...FR_FLAGS,
  ...FR_REMIND,
  ...FR_PETS,
  ...FR_PET_CARE,
  ...FR_SALES,
  ...FR_CUSTOMERS,
  ...FR_PREPAID,
  ...FR_MONEY,
  ...FR_STOCK,
  ...FR_PAY,
  ...FR_REPORTS,
  ...FR_PLAN,
};
