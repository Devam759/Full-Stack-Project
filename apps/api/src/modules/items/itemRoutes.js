/**
 * @file apps/api/src/modules/items/itemRoutes.js
 * Express router for item management, search, and availability.
 */

import { Router } from 'express';
import validate from '../../common/validate.js';
import {
  authenticate,
  requireVerifiedEmail,
  requireNotFrozen,
  requireNotSuspended,
} from '../../common/authMiddleware.js';
import {
  createItemSchema,
  updateItemSchema,
  itemSearchQuerySchema,
  itemAvailabilityQuerySchema,
  manageItemAvailabilitySchema,
} from '@borrowloop/shared';
import * as itemController from './itemController.js';

export const itemRouter = Router();

itemRouter.post(
  '/',
  authenticate(),
  requireVerifiedEmail,
  requireNotFrozen,
  requireNotSuspended,
  validate({ body: createItemSchema }),
  itemController.createItem,
);

itemRouter.get(
  '/',
  authenticate(),
  validate({ query: itemSearchQuerySchema }),
  itemController.searchItems,
);

itemRouter.get('/mine', authenticate(), itemController.getUserItems);

itemRouter.get('/:id', authenticate(), itemController.getItemById);

itemRouter.patch(
  '/:id',
  authenticate(),
  validate({ body: updateItemSchema }),
  itemController.updateItem,
);

itemRouter.delete('/:id', authenticate(), itemController.deleteItem);

itemRouter.get(
  '/:id/availability',
  authenticate(),
  validate({ query: itemAvailabilityQuerySchema }),
  itemController.getItemAvailability,
);

itemRouter.post(
  '/:id/availability/block',
  authenticate(),
  validate({ body: manageItemAvailabilitySchema }),
  itemController.blockItemDates,
);

itemRouter.post(
  '/:id/availability/unblock',
  authenticate(),
  validate({ body: manageItemAvailabilitySchema }),
  itemController.unblockItemDates,
);

export default itemRouter;
