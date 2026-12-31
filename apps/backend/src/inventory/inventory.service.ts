import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType, StockTransferStatus } from '@prisma/client';
import { addDec, dec, subDec } from '../common/decimal.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateInventoryItemDto,
  CreateStockTransferDto,
  CreateSupplierDto,
  StockAdjustmentDto,
} from './dto/inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  listSuppliers(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.supplier.findMany({ where: { tenantId, isActive: true }, orderBy: { name: 'asc' } }),
    );
  }

  async createSupplier(tenantId: string, dto: CreateSupplierDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.supplier.findUnique({
        where: { tenantId_code: { tenantId, code: dto.code } },
      });
      if (dup) throw new ConflictException('Supplier code already exists');
      return tx.supplier.create({ data: { tenantId, ...dto, nameAr: dto.nameAr ?? dto.name } });
    });
  }

  listCategories(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.inventoryCategory.findMany({
        where: { tenantId, isActive: true },
        orderBy: { name: 'asc' },
      }),
    );
  }

  listUnits(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.unit.findMany({ where: { tenantId }, orderBy: { name: 'asc' } }),
    );
  }

  async listItems(tenantId: string, branchId?: string, search?: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const items = await tx.inventoryItem.findMany({
        where: {
          tenantId,
          deletedAt: null,
          isActive: true,
          ...(search
            ? {
                OR: [
                  { sku: { contains: search, mode: 'insensitive' } },
                  { name: { contains: search, mode: 'insensitive' } },
                  { nameAr: { contains: search, mode: 'insensitive' } },
                  { genericName: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true, nameAr: true } },
          unit: { select: { id: true, code: true, name: true, nameAr: true, symbol: true } },
          batches: {
            where: {
              quantity: { gt: 0 },
              ...(branchId ? { branchId } : {}),
            },
            orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
          },
        },
        orderBy: { name: 'asc' },
      });

      return items.map((item) => {
        const totalStock = item.batches.reduce(
          (sum, b) => addDec(sum, b.quantity),
          new Prisma.Decimal(0),
        );
        const isLowStock = totalStock.lte(dec(item.reorderLevel));
        return {
          ...item,
          totalStock: totalStock.toFixed(2),
          isLowStock,
        };
      });
    });
  }

  async createItem(tenantId: string, actorUserId: string, dto: CreateInventoryItemDto) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const dup = await tx.inventoryItem.findUnique({
        where: { tenantId_sku: { tenantId, sku: dto.sku } },
      });
      if (dup) throw new ConflictException('Inventory item SKU already exists');

      const unit = await tx.unit.findFirst({ where: { id: dto.unitId, tenantId } });
      if (!unit) throw new NotFoundException('Unit not found');

      const item = await tx.inventoryItem.create({
        data: {
          tenantId,
          categoryId: dto.categoryId ?? null,
          unitId: dto.unitId,
          sku: dto.sku,
          name: dto.name,
          nameAr: dto.nameAr ?? dto.name,
          itemType: dto.itemType ?? 'MEDICINE',
          genericName: dto.genericName ?? null,
          manufacturer: dto.manufacturer ?? null,
          costPrice: dec(dto.costPrice ?? '0'),
          sellingPrice: dec(dto.sellingPrice ?? '0'),
          reorderLevel: dec(dto.reorderLevel ?? '0'),
          trackBatches: dto.trackBatches ?? true,
          trackExpiry: dto.trackExpiry ?? true,
        },
        include: { category: true, unit: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorUserId,
          action: 'INVENTORY_ITEM_CREATED',
          entityType: 'INVENTORY_ITEM',
          entityId: item.id,
          newValues: { sku: item.sku, name: item.name },
        },
      });
      return item;
    });
  }

  private isOutbound(type: StockMovementType): boolean {
    return (
      type === StockMovementType.DISPENSE_OUT ||
      type === StockMovementType.ADJUSTMENT_OUT ||
      type === StockMovementType.TRANSFER_OUT ||
      type === StockMovementType.EXPIRED_WRITE_OFF
    );
  }

  async adjustStock(tenantId: string, actorUserId: string, dto: StockAdjustmentDto) {
    const qty = dec(dto.quantity);
    if (qty.lte(0)) throw new BadRequestException('Quantity must be greater than zero');

    return this.prisma.runInTenantContext(tenantId, dto.branchId, async (tx) => {
      return this.applyStockDeltaTx(tx, {
        tenantId,
        branchId: dto.branchId,
        itemId: dto.itemId,
        supplierId: dto.supplierId ?? null,
        type: dto.type,
        quantity: qty,
        unitCost: dto.unitCost ? dec(dto.unitCost) : null,
        batchNumber: dto.batchNumber ?? null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        referenceType: 'MANUAL_ADJUSTMENT',
        referenceId: null,
        notes: dto.notes ?? null,
        actorUserId,
      });
    });
  }

  private async applyStockDeltaTx(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      branchId: string;
      itemId: string;
      supplierId: string | null;
      type: StockMovementType;
      quantity: Prisma.Decimal;
      unitCost: Prisma.Decimal | null;
      batchNumber: string | null;
      expiryDate: Date | null;
      referenceType: string;
      referenceId: string | null;
      notes: string | null;
      actorUserId: string;
    },
  ) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${params.branchId}:${params.itemId}`}))`;

    const item = await tx.inventoryItem.findFirst({
      where: { id: params.itemId, tenantId: params.tenantId, deletedAt: null },
    });
    if (!item) throw new NotFoundException('Inventory item not found');

    const cost = params.unitCost ?? item.costPrice;

    if (!this.isOutbound(params.type)) {
      const batchNo = params.batchNumber?.trim() || 'GENERAL';
      const existingBatch = await tx.stockBatch.findUnique({
        where: {
          branchId_itemId_batchNumber: {
            branchId: params.branchId,
            itemId: params.itemId,
            batchNumber: batchNo,
          },
        },
      });

      const batch = existingBatch
        ? await tx.stockBatch.update({
            where: { id: existingBatch.id },
            data: {
              quantity: addDec(existingBatch.quantity, params.quantity),
              unitCost: cost,
              ...(params.expiryDate ? { expiryDate: params.expiryDate } : {}),
            },
          })
        : await tx.stockBatch.create({
            data: {
              tenantId: params.tenantId,
              branchId: params.branchId,
              itemId: params.itemId,
              supplierId: params.supplierId,
              batchNumber: batchNo,
              expiryDate: params.expiryDate,
              quantity: params.quantity,
              unitCost: cost,
            },
          });

      return tx.stockMovement.create({
        data: {
          tenantId: params.tenantId,
          branchId: params.branchId,
          itemId: params.itemId,
          batchId: batch.id,
          type: params.type,
          quantityDelta: params.quantity,
          unitCost: cost,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          notes: params.notes,
          createdBy: params.actorUserId,
        },
      });
    }

    // Outbound FEFO consumption
    const batches = await tx.stockBatch.findMany({
      where: {
        tenantId: params.tenantId,
        branchId: params.branchId,
        itemId: params.itemId,
        quantity: { gt: 0 },
        ...(params.batchNumber ? { batchNumber: params.batchNumber } : {}),
      },
      orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });

    const totalAvail = batches.reduce((acc, b) => addDec(acc, b.quantity), new Prisma.Decimal(0));
    if (totalAvail.lt(params.quantity)) {
      throw new ConflictException({
        errorCode: 'INSUFFICIENT_STOCK',
        message: `Insufficient stock for ${item.name} (requested ${params.quantity.toString()}, available ${totalAvail.toString()})`,
      });
    }

    let remaining = params.quantity;
    let lastMovement: any = null;
    for (const batch of batches) {
      if (remaining.lte(0)) break;
      const take = remaining.gt(batch.quantity) ? batch.quantity : remaining;
      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { quantity: subDec(batch.quantity, take) },
      });
      lastMovement = await tx.stockMovement.create({
        data: {
          tenantId: params.tenantId,
          branchId: params.branchId,
          itemId: params.itemId,
          batchId: batch.id,
          type: params.type,
          quantityDelta: take.negated(),
          unitCost: batch.unitCost,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          notes: params.notes,
          createdBy: params.actorUserId,
        },
      });
      remaining = subDec(remaining, take);
    }

    return lastMovement;
  }

  listMovements(tenantId: string, branchId?: string, itemId?: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.stockMovement.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId } : {}),
          ...(itemId ? { itemId } : {}),
        },
        include: {
          item: { select: { id: true, sku: true, name: true, nameAr: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
          batch: { select: { batchNumber: true, expiryDate: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  async getAlerts(tenantId: string, branchId?: string, expiryDays = 60) {
    const horizon = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const items = await this.listItems(tenantId, branchId);
      const lowStock = items.filter((i) => i.isLowStock);

      const expiringBatches = await tx.stockBatch.findMany({
        where: {
          tenantId,
          ...(branchId ? { branchId } : {}),
          quantity: { gt: 0 },
          expiryDate: { lte: horizon },
        },
        include: {
          item: { select: { id: true, sku: true, name: true, nameAr: true } },
          branch: { select: { id: true, name: true, nameAr: true } },
        },
        orderBy: { expiryDate: 'asc' },
      });

      return { lowStock, expiringBatches };
    });
  }

  listTransfers(tenantId: string) {
    return this.prisma.runInTenantContext(tenantId, null, (tx) =>
      tx.stockTransfer.findMany({
        where: { tenantId },
        include: {
          fromBranch: { select: { id: true, name: true, nameAr: true } },
          toBranch: { select: { id: true, name: true, nameAr: true } },
          items: {
            include: { item: { select: { id: true, sku: true, name: true, nameAr: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createTransfer(tenantId: string, actorUserId: string, dto: CreateStockTransferDto) {
    if (dto.fromBranchId === dto.toBranchId) {
      throw new BadRequestException('Source and destination branches must differ');
    }
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Transfer must contain at least one item');
    }

    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const [fromB, toB] = await Promise.all([
        tx.branch.findFirst({ where: { id: dto.fromBranchId, tenantId } }),
        tx.branch.findFirst({ where: { id: dto.toBranchId, tenantId } }),
      ]);
      if (!fromB || !toB) throw new NotFoundException('Branch not found in tenant');

      const count = await tx.stockTransfer.count({ where: { tenantId } });
      const transferNumber = `TRF-${String(count + 1).padStart(6, '0')}`;

      const transfer = await tx.stockTransfer.create({
        data: {
          tenantId,
          fromBranchId: dto.fromBranchId,
          toBranchId: dto.toBranchId,
          transferNumber,
          status: StockTransferStatus.IN_TRANSIT,
          notes: dto.notes ?? null,
          createdBy: actorUserId,
        },
      });

      for (const line of dto.items) {
        const qty = dec(line.quantity);
        if (qty.lte(0)) throw new BadRequestException('Transfer quantity must be positive');

        const movement = await this.applyStockDeltaTx(tx, {
          tenantId,
          branchId: dto.fromBranchId,
          itemId: line.itemId,
          supplierId: null,
          type: StockMovementType.TRANSFER_OUT,
          quantity: qty,
          unitCost: null,
          batchNumber: line.batchNumber ?? null,
          expiryDate: null,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          notes: `Transfer ${transferNumber}`,
          actorUserId,
        });

        await tx.stockTransferItem.create({
          data: {
            tenantId,
            transferId: transfer.id,
            itemId: line.itemId,
            batchNumber: line.batchNumber ?? null,
            quantity: qty,
            unitCost: movement.unitCost,
          },
        });
      }

      return tx.stockTransfer.findUnique({
        where: { id: transfer.id },
        include: { items: true, fromBranch: true, toBranch: true },
      });
    });
  }

  async receiveTransfer(tenantId: string, actorUserId: string, transferId: string) {
    return this.prisma.runInTenantContext(tenantId, null, async (tx) => {
      const claim = await tx.stockTransfer.updateMany({
        where: { id: transferId, tenantId, status: StockTransferStatus.IN_TRANSIT },
        data: {
          status: StockTransferStatus.RECEIVED,
          receivedBy: actorUserId,
          receivedAt: new Date(),
        },
      });
      if (claim.count === 0) {
        throw new ConflictException('Transfer not found or already processed');
      }

      const transfer = await tx.stockTransfer.findUniqueOrThrow({
        where: { id: transferId },
        include: { items: true },
      });

      for (const line of transfer.items) {
        await this.applyStockDeltaTx(tx, {
          tenantId,
          branchId: transfer.toBranchId,
          itemId: line.itemId,
          supplierId: null,
          type: StockMovementType.TRANSFER_IN,
          quantity: line.quantity,
          unitCost: line.unitCost,
          batchNumber: line.batchNumber ?? `TRF-${transfer.transferNumber}`,
          expiryDate: line.expiryDate,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          notes: `Received transfer ${transfer.transferNumber}`,
          actorUserId,
        });
      }

      return transfer;
    });
  }
}
