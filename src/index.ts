import {
	type HttpRequest,
	Signer,
	type SignerOptions,
	SignerSingleton,
} from "@fgiova/aws-signature";
import { type Dispatcher, getGlobalDispatcher, MockAgent, Pool } from "undici";
import type {
	BatchGetItemInput,
	BatchGetItemOutput,
	BatchWriteItemInput,
	BatchWriteItemOutput,
	DeleteItemInput,
	DeleteItemOutput,
	DynamoDBTarget,
	GetItemInput,
	GetItemOutput,
	Key,
	KeysAndAttributes,
	PutItemInput,
	PutItemOutput,
	QueryInput,
	QueryOutput,
	ScanInput,
	ScanOutput,
	TransactGetItemsInput,
	TransactGetItemsOutput,
	TransactWriteItemsInput,
	TransactWriteItemsOutput,
	UpdateItemInput,
	UpdateItemOutput,
	WriteRequest,
} from "./schemas";

export class MiniDynamoClient {
	private readonly pool: Pool | Dispatcher;
	private readonly signer: Signer;
	private readonly region: string;
	private readonly endpoint: string;
	private readonly host: string;
	private defaultDestroySigner = true;

	constructor(
		region: string,
		endpoint?: string,
		undiciOptions?: Pool.Options,
		signer?: Signer | SignerOptions,
	) {
		this.region = region;
		this.endpoint = endpoint ?? `https://dynamodb.${region}.amazonaws.com`;
		this.host = new URL(this.endpoint).host;
		const globalDispatcher = getGlobalDispatcher();
		this.pool =
			globalDispatcher instanceof MockAgent
				? (globalDispatcher as MockAgent).get(this.endpoint)
				: new Pool(this.endpoint, undiciOptions);

		if (signer instanceof Signer) {
			this.signer = signer;
		} else if (signer) {
			this.signer = new Signer(signer);
		} else {
			this.defaultDestroySigner = false;
			this.signer = SignerSingleton.getSigner();
		}
	}

	async destroy(signer: boolean = this.defaultDestroySigner) {
		return Promise.all([
			this.pool.destroy(),
			(signer && this.signer.destroy()) || true,
		]);
	}

	private async dynamoRequest<B, R>(
		body: B,
		target: DynamoDBTarget,
		JSONResponse = true,
	) {
		const requestBody = JSON.stringify(body);

		const requestData: HttpRequest = await this.signer.request(
			{
				method: "POST",
				path: "/",
				headers: {
					"X-Amz-Target": `DynamoDB_20120810.${target}`,
					Host: this.host,
				},
				body: requestBody,
			},
			"dynamodb",
			this.region,
		);

		const response = await this.pool.request({
			path: "/",
			method: requestData.method,
			headers: {
				"Content-Type": "application/x-amz-json-1.0",
				"Content-Length": Buffer.byteLength(requestBody).toString(),
				...requestData.headers,
			},
			body: requestBody,
		});

		if (response.statusCode !== 200) {
			let message = await response.body.text();
			try {
				const parsedBody = JSON.parse(message);
				message = parsedBody.message ?? parsedBody.Message ?? message;
				// biome-ignore lint/correctness/noUnusedVariables: must be an empty catch
			} catch (e) {
				// do nothing
			}
			throw Error(message);
		}

		if (JSONResponse) {
			try {
				return (await response.body.json()) as R;
			} catch (e) {
				await response.body.dump().catch(() => {});
				throw e;
			}
		}
		await response.body.dump();
		return true as R;
	}

	async putItem(input: PutItemInput) {
		return this.dynamoRequest<PutItemInput, PutItemOutput>(input, "PutItem");
	}

	async getItem(input: GetItemInput) {
		return this.dynamoRequest<GetItemInput, GetItemOutput>(input, "GetItem");
	}

	async deleteItem(input: DeleteItemInput) {
		return this.dynamoRequest<DeleteItemInput, DeleteItemOutput>(
			input,
			"DeleteItem",
		);
	}

	async updateItem(input: UpdateItemInput) {
		return this.dynamoRequest<UpdateItemInput, UpdateItemOutput>(
			input,
			"UpdateItem",
		);
	}

	async query(input: QueryInput) {
		return this.dynamoRequest<QueryInput, QueryOutput>(input, "Query");
	}

	async scan(input: ScanInput) {
		return this.dynamoRequest<ScanInput, ScanOutput>(input, "Scan");
	}

	async batchWriteItem(input: BatchWriteItemInput) {
		const allTableNames = Object.keys(input.RequestItems);
		const totalItems = allTableNames.reduce(
			(sum, table) => sum + input.RequestItems[table].length,
			0,
		);

		if (totalItems <= 25) {
			return this.dynamoRequest<BatchWriteItemInput, BatchWriteItemOutput>(
				input,
				"BatchWriteItem",
			);
		}

		const chunks = this.splitBatchWriteItems(input.RequestItems);
		const result: BatchWriteItemOutput = {};

		for (const chunk of chunks) {
			const chunkResult = await this.dynamoRequest<
				BatchWriteItemInput,
				BatchWriteItemOutput
			>(
				{
					...input,
					RequestItems: chunk,
				},
				"BatchWriteItem",
			);

			if (chunkResult.UnprocessedItems) {
				if (!result.UnprocessedItems) result.UnprocessedItems = {};
				for (const table of Object.keys(chunkResult.UnprocessedItems)) {
					if (!result.UnprocessedItems[table])
						result.UnprocessedItems[table] = [];
					result.UnprocessedItems[table].push(
						...chunkResult.UnprocessedItems[table],
					);
				}
			}
			if (chunkResult.ConsumedCapacity) {
				if (!result.ConsumedCapacity) result.ConsumedCapacity = [];
				result.ConsumedCapacity.push(...chunkResult.ConsumedCapacity);
			}
		}

		return result;
	}

	async batchGetItem(input: BatchGetItemInput) {
		const allTableNames = Object.keys(input.RequestItems);
		const totalItems = allTableNames.reduce(
			(sum, table) => sum + input.RequestItems[table].Keys.length,
			0,
		);

		if (totalItems <= 100) {
			return this.dynamoRequest<BatchGetItemInput, BatchGetItemOutput>(
				input,
				"BatchGetItem",
			);
		}

		const chunks = this.splitBatchGetItems(input.RequestItems);
		const result: BatchGetItemOutput = {};

		for (const chunk of chunks) {
			const chunkResult = await this.dynamoRequest<
				BatchGetItemInput,
				BatchGetItemOutput
			>(
				{
					...input,
					RequestItems: chunk,
				},
				"BatchGetItem",
			);

			if (chunkResult.Responses) {
				if (!result.Responses) result.Responses = {};
				for (const table of Object.keys(chunkResult.Responses)) {
					if (!result.Responses[table]) result.Responses[table] = [];
					result.Responses[table].push(...chunkResult.Responses[table]);
				}
			}
			if (chunkResult.UnprocessedKeys) {
				if (!result.UnprocessedKeys) result.UnprocessedKeys = {};
				for (const table of Object.keys(chunkResult.UnprocessedKeys)) {
					result.UnprocessedKeys[table] = chunkResult.UnprocessedKeys[table];
				}
			}
			if (chunkResult.ConsumedCapacity) {
				if (!result.ConsumedCapacity) result.ConsumedCapacity = [];
				result.ConsumedCapacity.push(...chunkResult.ConsumedCapacity);
			}
		}

		return result;
	}

	async transactWriteItems(input: TransactWriteItemsInput) {
		return this.dynamoRequest<
			TransactWriteItemsInput,
			TransactWriteItemsOutput
		>(input, "TransactWriteItems");
	}

	async transactGetItems(input: TransactGetItemsInput) {
		return this.dynamoRequest<TransactGetItemsInput, TransactGetItemsOutput>(
			input,
			"TransactGetItems",
		);
	}

	private splitBatchWriteItems(
		requestItems: Record<string, WriteRequest[]>,
		maxItems = 25,
	): Record<string, WriteRequest[]>[] {
		const allItems: { table: string; request: WriteRequest }[] = [];
		for (const table of Object.keys(requestItems)) {
			for (const request of requestItems[table]) {
				allItems.push({ table, request });
			}
		}

		const chunks: Record<string, WriteRequest[]>[] = [];
		for (let i = 0; i < allItems.length; i += maxItems) {
			const chunk: Record<string, WriteRequest[]> = {};
			const slice = allItems.slice(i, i + maxItems);
			for (const item of slice) {
				if (!chunk[item.table]) chunk[item.table] = [];
				chunk[item.table].push(item.request);
			}
			chunks.push(chunk);
		}

		return chunks;
	}

	private splitBatchGetItems(
		requestItems: Record<string, KeysAndAttributes>,
		maxItems = 100,
	): Record<string, KeysAndAttributes>[] {
		const allItems: {
			table: string;
			key: Record<string, unknown>;
			meta: Record<string, unknown>;
		}[] = [];
		for (const table of Object.keys(requestItems)) {
			const { Keys, ...meta } = requestItems[table];
			for (const key of Keys) {
				allItems.push({ table, key, meta });
			}
		}

		const chunks: Record<string, KeysAndAttributes>[] = [];
		for (let i = 0; i < allItems.length; i += maxItems) {
			const chunk: Record<string, KeysAndAttributes> = {};
			const slice = allItems.slice(i, i + maxItems);
			for (const item of slice) {
				if (!chunk[item.table]) {
					chunk[item.table] = { ...item.meta, Keys: [] };
				}
				chunk[item.table].Keys.push(<Key>item.key);
			}
			chunks.push(chunk);
		}

		return chunks;
	}
}

export type * from "./schemas";
