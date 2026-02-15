import type { BuiltPlugins, TestOpts } from "@tapjs/test";
import { type Test, test } from "tap";

process.env.AWS_ACCESS_KEY_ID = "foo";
process.env.AWS_SECRET_ACCESS_KEY = "bar";
process.env.AWS_REGION = "eu-central-1";

import { Signer } from "@fgiova/aws-signature";
import { MockAgent, setGlobalDispatcher, getGlobalDispatcher } from "undici";
import { MiniDynamoClient } from "../../src";

const tableName = "test-table";

type TestContext = {
	client: MiniDynamoClient;
	mockAgent: MockAgent;
	mockPool: ReturnType<MockAgent["get"]>;
};

type TestWithContext = Omit<
	Test<BuiltPlugins, TestOpts> & BuiltPlugins,
	"context"
> & { context: TestContext };

test("MiniDynamoClient", async (t: TestWithContext) => {
	t.beforeEach(async (t: TestWithContext) => {
		const mockAgent = new MockAgent();
		mockAgent.disableNetConnect();
		const mockPool = mockAgent.get(
			"https://dynamodb.eu-central-1.amazonaws.com",
		);
		const client = new MiniDynamoClient("eu-central-1", undefined, {
			factory: () => mockPool,
		});
		t.context = { mockPool, mockAgent, client };
	});
	t.afterEach(async (t: TestWithContext) => {
		await t.context.mockPool.close();
		await t.context.mockAgent.close();
	});

	t.test("putItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const item = { id: { S: "123" }, name: { S: "test" } };

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.PutItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.putItem({
			TableName: tableName,
			Item: item,
		});
		t.same(result, {});
	});

	t.test("getItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const responseItem = { id: { S: "123" }, name: { S: "test" } };

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				200,
				{
					Item: responseItem,
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.getItem({
			TableName: tableName,
			Key: { id: { S: "123" } },
		});
		t.same(result, { Item: responseItem });
	});

	t.test("deleteItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.DeleteItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.deleteItem({
			TableName: tableName,
			Key: { id: { S: "123" } },
		});
		t.same(result, {});
	});

	t.test("updateItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const updatedAttributes = { id: { S: "123" }, name: { S: "updated" } };

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.UpdateItem",
				},
			})
			.reply(
				200,
				{
					Attributes: updatedAttributes,
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.updateItem({
			TableName: tableName,
			Key: { id: { S: "123" } },
			UpdateExpression: "SET #n = :name",
			ExpressionAttributeNames: { "#n": "name" },
			ExpressionAttributeValues: { ":name": { S: "updated" } },
			ReturnValues: "ALL_NEW",
		});
		t.same(result, { Attributes: updatedAttributes });
	});

	t.test("query", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const items = [
			{ id: { S: "123" }, name: { S: "test1" } },
			{ id: { S: "456" }, name: { S: "test2" } },
		];

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.Query",
				},
			})
			.reply(
				200,
				{
					Items: items,
					Count: 2,
					ScannedCount: 2,
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "id = :id",
			ExpressionAttributeValues: { ":id": { S: "123" } },
		});
		t.same(result, { Items: items, Count: 2, ScannedCount: 2 });
	});

	t.test("scan", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const items = [{ id: { S: "123" }, name: { S: "test1" } }];

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.Scan",
				},
			})
			.reply(
				200,
				{
					Items: items,
					Count: 1,
					ScannedCount: 1,
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.scan({
			TableName: tableName,
		});
		t.same(result, { Items: items, Count: 1, ScannedCount: 1 });
	});

	t.test("batchWriteItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.batchWriteItem({
			RequestItems: {
				[tableName]: [
					{ PutRequest: { Item: { id: { S: "1" }, name: { S: "a" } } } },
					{ PutRequest: { Item: { id: { S: "2" }, name: { S: "b" } } } },
				],
			},
		});
		t.same(result, {});
	});

	t.test(
		"batchWriteItem with more than 25 items",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const requests = Array.from({ length: 30 }, (_, i) => ({
				PutRequest: { Item: { id: { S: `${i}` }, name: { S: `item-${i}` } } },
			}));

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchWriteItem({
				RequestItems: {
					[tableName]: requests,
				},
			});
			t.same(result, {});
		},
	);

	t.test("batchWriteItem with UnprocessedItems", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const unprocessed = [
			{ PutRequest: { Item: { id: { S: "fail" }, name: { S: "fail" } } } },
		];

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
				},
			})
			.reply(
				200,
				{
					UnprocessedItems: { [tableName]: unprocessed },
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.batchWriteItem({
			RequestItems: {
				[tableName]: [
					{ PutRequest: { Item: { id: { S: "1" }, name: { S: "a" } } } },
				],
			},
		});
		t.same(result, { UnprocessedItems: { [tableName]: unprocessed } });
	});

	t.test("batchGetItem", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const responseItems = [
			{ id: { S: "1" }, name: { S: "a" } },
			{ id: { S: "2" }, name: { S: "b" } },
		];

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.BatchGetItem",
				},
			})
			.reply(
				200,
				{
					Responses: { [tableName]: responseItems },
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.batchGetItem({
			RequestItems: {
				[tableName]: {
					Keys: [{ id: { S: "1" } }, { id: { S: "2" } }],
				},
			},
		});
		t.same(result, { Responses: { [tableName]: responseItems } });
	});

	t.test(
		"batchGetItem with more than 100 items",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const keys = Array.from({ length: 120 }, (_, i) => ({
				id: { S: `${i}` },
			}));
			const responseItems1 = keys
				.slice(0, 100)
				.map((k) => ({ ...k, name: { S: "val" } }));
			const responseItems2 = keys
				.slice(100)
				.map((k) => ({ ...k, name: { S: "val" } }));

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems1 },
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems2 },
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchGetItem({
				RequestItems: {
					[tableName]: {
						Keys: keys,
					},
				},
			});
			t.same(result, {
				Responses: { [tableName]: [...responseItems1, ...responseItems2] },
			});
		},
	);

	t.test("transactWriteItems", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.TransactWriteItems",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.transactWriteItems({
			TransactItems: [
				{
					Put: {
						TableName: tableName,
						Item: { id: { S: "1" }, name: { S: "a" } },
					},
				},
				{
					Delete: {
						TableName: tableName,
						Key: { id: { S: "2" } },
					},
				},
			],
		});
		t.same(result, {});
	});

	t.test("transactGetItems", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;
		const responses = [
			{ Item: { id: { S: "1" }, name: { S: "a" } } },
			{ Item: { id: { S: "2" }, name: { S: "b" } } },
		];

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.TransactGetItems",
				},
			})
			.reply(
				200,
				{
					Responses: responses,
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.transactGetItems({
			TransactItems: [
				{ Get: { TableName: tableName, Key: { id: { S: "1" } } } },
				{ Get: { TableName: tableName, Key: { id: { S: "2" } } } },
			],
		});
		t.same(result, { Responses: responses });
	});

	t.test("constructor with Signer instance", async (t: TestWithContext) => {
		const mockAgent = new MockAgent();
		mockAgent.disableNetConnect();
		const mockPool = mockAgent.get(
			"https://dynamodb.eu-central-1.amazonaws.com",
		);
		const signer = new Signer();
		const client = new MiniDynamoClient(
			"eu-central-1",
			undefined,
			{
				factory: () => mockPool,
			},
			signer,
		);

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.getItem({
			TableName: tableName,
			Key: { id: { S: "123" } },
		});
		t.same(result, {});

		await signer.destroy();
		await mockPool.close();
		await mockAgent.close();
	});

	t.test("constructor with SignerOptions", async (t: TestWithContext) => {
		const mockAgent = new MockAgent();
		mockAgent.disableNetConnect();
		const mockPool = mockAgent.get(
			"https://dynamodb.eu-central-1.amazonaws.com",
		);
		const client = new MiniDynamoClient(
			"eu-central-1",
			undefined,
			{
				factory: () => mockPool,
			},
			{
				credentials: {
					region: "eu-central-1",
					accessKeyId: "testKey",
					secretAccessKey: "testSecret",
				},
			},
		);

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.getItem({
			TableName: tableName,
			Key: { id: { S: "123" } },
		});
		t.same(result, {});

		await mockPool.close();
		await mockAgent.close();
	});

	t.test("custom endpoint", async (t: TestWithContext) => {
		const mockAgent = new MockAgent();
		mockAgent.disableNetConnect();
		const mockPool = mockAgent.get("http://localhost:8000");
		const client = new MiniDynamoClient(
			"eu-central-1",
			"http://localhost:8000",
			{
				factory: () => mockPool,
			},
		);

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				200,
				{ Item: { id: { S: "local" } } },
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await client.getItem({
			TableName: tableName,
			Key: { id: { S: "local" } },
		});
		t.same(result, { Item: { id: { S: "local" } } });

		await mockPool.close();
		await mockAgent.close();
	});

	t.test("dynamoRequest with JSONResponse false", async (t: TestWithContext) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.PutItem",
				},
			})
			.reply(
				200,
				{},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		const result = await (client as any).dynamoRequest(
			{ TableName: tableName, Item: { id: { S: "1" } } },
			"PutItem",
			false,
		);
		t.equal(result, true);
	});

	t.test(
		"batchWriteItem with more than 25 items and UnprocessedItems",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const requests = Array.from({ length: 30 }, (_, i) => ({
				PutRequest: {
					Item: { id: { S: `${i}` }, name: { S: `item-${i}` } },
				},
			}));

			const unprocessed1 = [
				{
					PutRequest: {
						Item: { id: { S: "fail1" }, name: { S: "fail1" } },
					},
				},
			];
			const unprocessed2 = [
				{
					PutRequest: {
						Item: { id: { S: "fail2" }, name: { S: "fail2" } },
					},
				},
			];

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{
						UnprocessedItems: { [tableName]: unprocessed1 },
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{
						UnprocessedItems: { [tableName]: unprocessed2 },
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchWriteItem({
				RequestItems: {
					[tableName]: requests,
				},
			});
			t.same(result, {
				UnprocessedItems: {
					[tableName]: [...unprocessed1, ...unprocessed2],
				},
			});
		},
	);

	t.test(
		"batchWriteItem with more than 25 items and ConsumedCapacity",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const requests = Array.from({ length: 30 }, (_, i) => ({
				PutRequest: {
					Item: { id: { S: `${i}` }, name: { S: `item-${i}` } },
				},
			}));

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{
						ConsumedCapacity: [
							{ TableName: tableName, CapacityUnits: 10 },
						],
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchWriteItem",
					},
				})
				.reply(
					200,
					{
						ConsumedCapacity: [
							{ TableName: tableName, CapacityUnits: 5 },
						],
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchWriteItem({
				RequestItems: {
					[tableName]: requests,
				},
			});
			t.same(result, {
				ConsumedCapacity: [
					{ TableName: tableName, CapacityUnits: 10 },
					{ TableName: tableName, CapacityUnits: 5 },
				],
			});
		},
	);

	t.test(
		"batchGetItem with more than 100 items and UnprocessedKeys",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const keys = Array.from({ length: 120 }, (_, i) => ({
				id: { S: `${i}` },
			}));
			const responseItems1 = keys
				.slice(0, 100)
				.map((k) => ({ ...k, name: { S: "val" } }));
			const responseItems2 = keys
				.slice(100)
				.map((k) => ({ ...k, name: { S: "val" } }));

			const unprocessedKeys = {
				Keys: [{ id: { S: "unprocessed" } }],
			};

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems1 },
						UnprocessedKeys: { [tableName]: unprocessedKeys },
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems2 },
						UnprocessedKeys: {
							[tableName]: {
								Keys: [{ id: { S: "unprocessed2" } }],
							},
						},
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchGetItem({
				RequestItems: {
					[tableName]: {
						Keys: keys,
					},
				},
			});
			t.same(result, {
				Responses: {
					[tableName]: [...responseItems1, ...responseItems2],
				},
				UnprocessedKeys: {
					[tableName]: {
						Keys: [{ id: { S: "unprocessed2" } }],
					},
				},
			});
		},
	);

	t.test(
		"batchGetItem with more than 100 items and ConsumedCapacity",
		async (t: TestWithContext) => {
			const { mockPool, client } = t.context;
			const keys = Array.from({ length: 120 }, (_, i) => ({
				id: { S: `${i}` },
			}));
			const responseItems1 = keys
				.slice(0, 100)
				.map((k) => ({ ...k, name: { S: "val" } }));
			const responseItems2 = keys
				.slice(100)
				.map((k) => ({ ...k, name: { S: "val" } }));

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems1 },
						ConsumedCapacity: [
							{ TableName: tableName, CapacityUnits: 50 },
						],
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.BatchGetItem",
					},
				})
				.reply(
					200,
					{
						Responses: { [tableName]: responseItems2 },
						ConsumedCapacity: [
							{ TableName: tableName, CapacityUnits: 10 },
						],
					},
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.batchGetItem({
				RequestItems: {
					[tableName]: {
						Keys: keys,
					},
				},
			});
			t.same(result, {
				Responses: {
					[tableName]: [...responseItems1, ...responseItems2],
				},
				ConsumedCapacity: [
					{ TableName: tableName, CapacityUnits: 50 },
					{ TableName: tableName, CapacityUnits: 10 },
				],
			});
		},
	);

	t.test(
		"constructor with MockAgent as global dispatcher",
		async (t: TestWithContext) => {
			const originalDispatcher = getGlobalDispatcher();
			const mockAgent = new MockAgent();
			mockAgent.disableNetConnect();
			setGlobalDispatcher(mockAgent);

			const mockPool = mockAgent.get(
				"https://dynamodb.eu-central-1.amazonaws.com",
			);
			const client = new MiniDynamoClient("eu-central-1");

			mockPool
				.intercept({
					path: "/",
					method: "POST",
					headers: {
						"x-amz-target": "DynamoDB_20120810.GetItem",
					},
				})
				.reply(
					200,
					{ Item: { id: { S: "mock-global" } } },
					{
						headers: { "content-type": "application/x-amz-json-1.0" },
					},
				);

			const result = await client.getItem({
				TableName: tableName,
				Key: { id: { S: "mock-global" } },
			});
			t.same(result, { Item: { id: { S: "mock-global" } } });

			setGlobalDispatcher(originalDispatcher);
			await mockPool.close();
			await mockAgent.close();
		},
	);

	t.test("destroy with signer=true", async (t: TestWithContext) => {
		const mockAgent = new MockAgent();
		mockAgent.disableNetConnect();
		const mockPool = mockAgent.get(
			"https://dynamodb.eu-central-1.amazonaws.com",
		);
		const signer = new Signer();
		const client = new MiniDynamoClient(
			"eu-central-1",
			undefined,
			{
				factory: () => mockPool,
			},
			signer,
		);

		const result = await client.destroy(true);
		t.ok(result);

		await mockPool.close();
		await mockAgent.close();
	});

	t.test("destroy", async (t: TestWithContext) => {
		const { client } = t.context;
		const result = await client.destroy();
		t.ok(result);
	});
});
