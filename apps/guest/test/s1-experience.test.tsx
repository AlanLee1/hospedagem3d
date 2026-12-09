import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullSceneController, Plan2DSceneController, type SceneLabel } from '@resort3d/scene';
import { FAMILY, renderPage, setupMockServer, tile, WEBGL } from './helpers';

setupMockServer();
afterEach(() => vi.restoreAllMocks());

class LabelScene extends NullSceneController {
  labels: readonly SceneLabel[] = [];
  setLabels(labels: readonly SceneLabel[]) {
    this.labels = labels;
  }
}

describe('S1-FE experience', () => {
  it('3D labels: POIs in the overview, rooms of the focused block, both operate like chips and tiles', async () => {
    const user = userEvent.setup();
    const scene = new LabelScene();
    renderPage(`/resort-demo?${FAMILY}&view=3d`, { caps: WEBGL, scene });
    await user.click(await screen.findByTestId('scene-poi-water-park'));
    expect(new URLSearchParams(location.search).get('place')).toBe('water-park');
    expect(screen.queryByTestId('scene-room-B-101')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bloco B' }));
    const label = await screen.findByTestId('scene-room-B-101');
    expect(scene.labels.filter((l) => l.kind === 'room')).toHaveLength(40);
    expect(scene.labels.filter((l) => l.kind === 'poi')).toHaveLength(8);
    await user.click(label);
    expect(new URLSearchParams(location.search).get('room')).toBe('B-101');
    await user.click(screen.getByRole('button', { name: 'Voltar à visão geral' }));
    await waitFor(() => expect(screen.queryByTestId('scene-room-B-101')).toBeNull());
  });

  it('plan title carries the view and the list shows view, floor and nearest POI', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${FAMILY}`);
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^Térreo · Vista /);
    await user.click(screen.getByRole('radio', { name: 'Lista' }));
    const [card] = await screen.findAllByRole('article');
    expect(within(card!).getByTestId('category-attrs').textContent).toMatch(/^Vista .+ · (térreo|\dº andar) · .+ a \d+ min$/);
  });

  it('if the plan cannot be drawn, the floor becomes a list with state.planError', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(Plan2DSceneController.prototype, 'load').mockRejectedValue(new Error('boom'));
    renderPage(`/resort-demo?${FAMILY}`);
    const fallback = await screen.findByTestId('plan-error');
    expect(fallback.textContent).toContain('Não conseguimos desenhar a planta');
    const rooms = within(fallback).getAllByRole('button');
    expect(rooms).toHaveLength(10);
    await user.click(rooms[0]!);
    expect(new URLSearchParams(location.search).get('room')).toBe('A-101');
  });
});
