import { Injectable } from '@nestjs/common';
import { Subscription } from './domain/subscription';

/**
 * Repositorio en memoria para que la demo corra sin base de datos.
 * La interfaz está pensada para reemplazarla por SQL Server / PostgreSQL sin tocar los servicios.
 */
export interface SubscriptionsRepository {
  save(subscription: Subscription): Promise<void>;
  findById(id: string): Promise<Subscription | undefined>;
  findByPreapprovalId(mpPreapprovalId: string): Promise<Subscription | undefined>;
}

export const SUBSCRIPTIONS_REPOSITORY = Symbol('SUBSCRIPTIONS_REPOSITORY');

@Injectable()
export class InMemorySubscriptionsRepository implements SubscriptionsRepository {
  private readonly items = new Map<string, Subscription>();

  async save(subscription: Subscription): Promise<void> {
    this.items.set(subscription.id, structuredClone(subscription));
  }

  async findById(id: string): Promise<Subscription | undefined> {
    const found = this.items.get(id);
    return found ? structuredClone(found) : undefined;
  }

  async findByPreapprovalId(mpPreapprovalId: string): Promise<Subscription | undefined> {
    for (const item of this.items.values()) {
      if (item.mpPreapprovalId === mpPreapprovalId) return structuredClone(item);
    }
    return undefined;
  }
}
