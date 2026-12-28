import { writeFile } from 'node:fs/promises';
import { CodeLanguage, Image, Snapflow } from '@snapflow/sdk';

const PYTHON_VERSION = '3.12';
const CREATE_TIMEOUT_SECONDS = 600;
const CHART_FILE = 'chart.png';
const CODE = `
import matplotlib.pyplot as plt

months = ["Jan", "Feb", "Mar"]
orders = [120, 180, 150]
print("total", sum(orders))
plt.bar(months, orders)
plt.title("Orders per month")
plt.show()
`;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create(
	{
		image: Image.debianSlim(PYTHON_VERSION).pipInstall(['matplotlib']),
		language: CodeLanguage.PYTHON,
	},
	{ timeout: CREATE_TIMEOUT_SECONDS }
);

const { exitCode, stdout, charts } = await sandbox.process.runCode(CODE);
console.log(exitCode, stdout);

const [chart] = charts;
if (chart?.png) {
	console.log(chart.type, chart.title);
	await writeFile(CHART_FILE, Buffer.from(chart.png, 'base64'));
}
