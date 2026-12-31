import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { appTestingModule } from '../../../../testing/test-providers';
import { AuthSession } from '../../../core/auth/auth-session';
import { PointsApi } from '../points-api';
import { RedemptionCode, Reward, RewardApi } from '../reward-api';
import { Rewards } from './rewards';

const reward = (over: Partial<Reward>): Reward => ({
  id: 1,
  nombre: 'Combo clásico',
  descripcion: 'Canguil y bebida',
  categoria: 'bar',
  tipo: 'producto',
  puntosRequeridos: 300,
  stock: 50,
  disponible: true,
  ...over
});
const DAY = 864e5;
const redemption = (over: Partial<RedemptionCode>): RedemptionCode => ({
  id: 1,
  codigo: 'T4RP9WHE',
  recompensa: reward({}),
  usuarioId: 1,
  fechaCanje: new Date(Date.now() - DAY).toISOString(),
  fechaVencimiento: new Date(Date.now() + DAY).toISOString(),
  usado: false,
  codigoQr: 'data:image/png;base64,AAAA',
  ...over
});

describe('Rewards', () => {
  let fixture: ComponentFixture<Rewards>;
  let page: HTMLElement;
  let redemptions: RedemptionCode[];
  const redeemReward = vi.fn();

  beforeEach(async () => {
    redemptions = [];
    redeemReward.mockReset().mockReturnValue(of({ success: true, codigo: 'NUEVO123', message: 'Canje listo' }));
    await TestBed.configureTestingModule(appTestingModule).compileComponents();
    vi.spyOn(TestBed.inject(AuthSession), 'isLoggedIn').mockReturnValue(true);
    const points = TestBed.inject(PointsApi);
    Object.assign(points, { points: signal(400) });
    vi.spyOn(points, 'getUserPoints').mockReturnValue(of());
    const api = TestBed.inject(RewardApi);
    vi.spyOn(api, 'getAllRewards').mockReturnValue(
      of([
        reward({}),
        reward({ id: 2, nombre: 'Asiento VIP', puntosRequeridos: 800 }),
        reward({ id: 3, nombre: 'Gomitas', puntosRequeridos: 100, stock: 0 })
      ])
    );
    vi.spyOn(api, 'getCategories').mockReturnValue(of(['bar']));
    vi.spyOn(api, 'getUserRedemptions').mockImplementation(() => of(redemptions));
    vi.spyOn(api, 'redeemReward').mockImplementation(redeemReward);
  });

  const open = async () => {
    fixture = TestBed.createComponent(Rewards);
    page = fixture.nativeElement;
    await settle();
  };
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const click = async (text: string) => {
    const button = [...page.querySelectorAll('button')].find((b) => b.textContent!.includes(text));
    button!.click();
    await settle();
  };
  const card = (name: string) =>
    [...page.querySelectorAll('app-reward-card')].find((c) => c.textContent!.includes(name)) as HTMLElement;
  const filled = (name: string) => card(name).querySelector<HTMLElement>('.talon')!.style.getPropertyValue('--lleno');

  it('el talón se llena según los puntos, y solo lleno se puede canjear', async () => {
    await open();
    expect(filled('Combo clásico')).toBe('100%');
    expect(card('Combo clásico').querySelector('button')).not.toBeNull();
    expect(filled('Asiento VIP')).toBe('50%');
    expect(card('Asiento VIP').textContent).toContain('Te faltan 400');
    expect(card('Asiento VIP').querySelector('button')).toBeNull();
  });

  it('una agotada no se puede canjear aunque alcancen los puntos', async () => {
    await open();
    expect(card('Gomitas').textContent).toContain('Agotado');
    expect(filled('Gomitas')).toBe('0%');
    expect(card('Gomitas').querySelector('button')).toBeNull();
  });

  it('canjea una sola vez y pasa a enseñar el código', async () => {
    await open();
    await click('Canjear');
    redemptions = [redemption({ codigo: 'NUEVO123' })];
    await click('Canjear por 300 puntos');
    expect(redeemReward).toHaveBeenCalledExactlyOnceWith(1);
    expect(page.querySelector('app-ticket-card')!.textContent).toContain('NUEVO123');
  });

  it('separa los códigos que sirven de los usados y los vencidos', async () => {
    const past = new Date(Date.now() - DAY).toISOString();
    redemptions = [
      redemption({}),
      redemption({ id: 2, codigo: 'USADO000', usado: true, fechaUso: past, codigoQr: null }),
      redemption({ id: 3, codigo: 'VENCIDO0', fechaVencimiento: past, codigoQr: null })
    ];
    await open();
    await click('Mis canjes');
    expect(page.querySelectorAll('app-ticket-card')).toHaveLength(1);
    expect([...page.querySelectorAll('.fila-c .sello')].map((s) => s.textContent)).toEqual(['Usado', 'Vencido']);
  });
});
