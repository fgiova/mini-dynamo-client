import { test } from "tap";

process.env.AWS_ACCESS_KEY_ID = "foo";
process.env.AWS_SECRET_ACCESS_KEY = "bar";
process.env.AWS_REGION = "eu-central-1";

import { MockAgent } from "undici";
import { MiniDynamoClient } from "../../src";

const tableName = "test-table";

test("MiniDynamoClient Errors", async (t) => {
	t.beforeEach(async (t) => {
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
	t.afterEach(async (t) => {
		await t.context.mockPool.close();
		await t.context.mockAgent.close();
	});

	t.test("error with JSON message field", async (t) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				400,
				{
					__type: "com.amazonaws.dynamodb.v20120810#ResourceNotFoundException",
					message: "Requested resource not found",
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		await t.rejects(
			client.getItem({
				TableName: tableName,
				Key: { id: { S: "123" } },
			}),
			{ message: "Requested resource not found" },
		);
	});

	t.test("error with JSON Message field (capital M)", async (t) => {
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
				400,
				{
					__type: "com.amazonaws.dynamodb.v20120810#ValidationException",
					Message: "One or more parameter values were invalid",
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		await t.rejects(
			client.putItem({
				TableName: tableName,
				Item: { id: { S: "123" } },
			}),
			{ message: "One or more parameter values were invalid" },
		);
	});

	t.test("error with plain text response", async (t) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.Query",
				},
			})
			.reply(500, "Internal Server Error", {
				headers: { "content-type": "text/plain" },
			});

		await t.rejects(
			client.query({
				TableName: tableName,
				KeyConditionExpression: "id = :id",
				ExpressionAttributeValues: { ":id": { S: "123" } },
			}),
			{ message: "Internal Server Error" },
		);
	});

	t.test("error with non-parseable JSON", async (t) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.Scan",
				},
			})
			.reply(503, "{invalid json", {
				headers: { "content-type": "application/x-amz-json-1.0" },
			});

		await t.rejects(
			client.scan({
				TableName: tableName,
			}),
			{ message: "{invalid json" },
		);
	});

	t.test("ConditionalCheckFailedException", async (t) => {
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
				400,
				{
					__type:
						"com.amazonaws.dynamodb.v20120810#ConditionalCheckFailedException",
					message: "The conditional request failed",
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		await t.rejects(
			client.putItem({
				TableName: tableName,
				Item: { id: { S: "123" } },
				ConditionExpression: "attribute_not_exists(id)",
			}),
			{ message: "The conditional request failed" },
		);
	});

	t.test("error with JSON response without message or Message fields", async (t) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(
				400,
				{
					__type: "com.amazonaws.dynamodb.v20120810#SomeError",
					detail: "no message field here",
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		await t.rejects(
			client.getItem({
				TableName: tableName,
				Key: { id: { S: "123" } },
			}),
			{ message: '{"__type":"com.amazonaws.dynamodb.v20120810#SomeError","detail":"no message field here"}' },
		);
	});

	t.test("error with invalid JSON on 200 response (body leak protection)", async (t) => {
		const { mockPool, client } = t.context;

		mockPool
			.intercept({
				path: "/",
				method: "POST",
				headers: {
					"x-amz-target": "DynamoDB_20120810.GetItem",
				},
			})
			.reply(200, "{invalid json", {
				headers: { "content-type": "application/x-amz-json-1.0" },
			});

		await t.rejects(
			client.getItem({
				TableName: tableName,
				Key: { id: { S: "123" } },
			}),
		);
	});

	t.test("TransactionCanceledException", async (t) => {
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
				400,
				{
					__type:
						"com.amazonaws.dynamodb.v20120810#TransactionCanceledException",
					message: "Transaction cancelled",
				},
				{
					headers: { "content-type": "application/x-amz-json-1.0" },
				},
			);

		await t.rejects(
			client.transactWriteItems({
				TransactItems: [
					{
						Put: {
							TableName: tableName,
							Item: { id: { S: "1" } },
						},
					},
				],
			}),
			{ message: "Transaction cancelled" },
		);
	});
});
