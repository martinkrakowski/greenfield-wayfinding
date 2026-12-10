import { registerPromotions } from '../config/promotions'
import { registerTenants } from '../config/tenants'
import { TEST_LISTINGS, TEST_PROMOTIONS, TEST_RECORDS } from './tenants'

// Every test file runs against the venue-neutral tenants, never the bundled venue's.
registerTenants(TEST_RECORDS)
registerPromotions(TEST_PROMOTIONS, TEST_LISTINGS)
