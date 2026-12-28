import { GpuCardAction, Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';

const snapflow = new Snapflow();
const machine = snapflow.machine(MACHINE_ID);

const { gpuCards } = await machine.get();
for (const card of gpuCards) {
	console.log(card.name, card.state);
	await machine.controlGpu({ cardId: card.id, action: GpuCardAction.Finish });
}
