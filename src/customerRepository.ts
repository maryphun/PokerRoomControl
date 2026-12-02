import { createBrowserLedger } from './browserLedger';
import { applyCustomerCommand, createCustomerLedger, removeLegacySampleCustomers } from './customers';

export const customerStorageName = 'poker-room-control.customers';
export const customerRepository = createBrowserLedger(customerStorageName, createCustomerLedger, applyCustomerCommand, {
  persistInitial: true,
  migrate: removeLegacySampleCustomers,
});
