import { createBrowserLedger } from './browserLedger';
import { applyCustomerCommand, createCustomerLedger } from './customers';

export const customerStorageName = 'poker-room-control.customers';
export const customerRepository = createBrowserLedger(customerStorageName, createCustomerLedger, applyCustomerCommand, true);
