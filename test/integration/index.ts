import "../helpers/localtest";

import { SignerSingleton } from "@fgiova/aws-signature";
import { teardown, test } from "tap";
import { MiniDynamoClient } from "../../src";
import { dynamoCleanup } from "../helpers/dynamoTable";

const tableName = "test-table";

teardown(async () => {
	await SignerSingleton.getSigner().destroy();
});

test("MiniDynamoClient integration", async (t) => {
	t.beforeEach(async (t) => {
		const client = new MiniDynamoClient(
			"eu-central-1",
			process.env.LOCALSTACK_ENDPOINT,
			undefined,
		);
		t.context = { client };
	});
	t.afterEach(async (t) => {
		await t.context.client.destroy(false);
		await dynamoCleanup(tableName);
	});

	await t.test("putItem and getItem", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "user#1" },
				sk: { S: "profile" },
				name: { S: "Francesco" },
				age: { N: "30" },
			},
		});

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "user#1" },
				sk: { S: "profile" },
			},
		});

		t.ok(result.Item);
		t.equal(result.Item?.pk?.S, "user#1");
		t.equal(result.Item?.name?.S, "Francesco");
		t.equal(result.Item?.age?.N, "30");
	});

	await t.test("putItem with condition expression", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "user#2" },
				sk: { S: "profile" },
				name: { S: "Test" },
			},
		});

		await t.rejects(
			client.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "user#2" },
					sk: { S: "profile" },
					name: { S: "Overwrite" },
				},
				ConditionExpression: "attribute_not_exists(pk)",
			}),
		);
	});

	await t.test("putItem and deleteItem", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "user#3" },
				sk: { S: "profile" },
				name: { S: "ToDelete" },
			},
		});

		const deleteResult = await client.deleteItem({
			TableName: tableName,
			Key: {
				pk: { S: "user#3" },
				sk: { S: "profile" },
			},
			ReturnValues: "ALL_OLD",
		});

		t.ok(deleteResult.Attributes);
		t.equal(deleteResult.Attributes?.name?.S, "ToDelete");

		const getResult = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "user#3" },
				sk: { S: "profile" },
			},
		});

		t.notOk(getResult.Item);
	});

	await t.test("updateItem", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "user#4" },
				sk: { S: "profile" },
				name: { S: "Original" },
			},
		});

		const result = await client.updateItem({
			TableName: tableName,
			Key: {
				pk: { S: "user#4" },
				sk: { S: "profile" },
			},
			UpdateExpression: "SET #n = :name, #a = :age",
			ExpressionAttributeNames: {
				"#n": "name",
				"#a": "age",
			},
			ExpressionAttributeValues: {
				":name": { S: "Updated" },
				":age": { N: "25" },
			},
			ReturnValues: "ALL_NEW",
		});

		t.ok(result.Attributes);
		t.equal(result.Attributes?.name?.S, "Updated");
		t.equal(result.Attributes?.age?.N, "25");
	});

	await t.test("query by partition key", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "order#1" },
				sk: { S: "item#1" },
				product: { S: "Widget" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "order#1" },
				sk: { S: "item#2" },
				product: { S: "Gadget" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "order#2" },
				sk: { S: "item#1" },
				product: { S: "Other" },
			},
		});

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "order#1" },
			},
		});

		t.equal(result.Count, 2);
		t.equal(result.Items?.length, 2);
	});

	await t.test("query with sort key condition", async (t) => {
		const { client } = t.context;

		for (let i = 1; i <= 5; i++) {
			await client.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "range#1" },
					sk: { S: `item#${String(i).padStart(3, "0")}` },
					value: { N: `${i}` },
				},
			});
		}

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk AND sk BETWEEN :start AND :end",
			ExpressionAttributeValues: {
				":pk": { S: "range#1" },
				":start": { S: "item#002" },
				":end": { S: "item#004" },
			},
		});

		t.equal(result.Count, 3);
	});

	await t.test("query with filter expression", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "filter#1" },
				sk: { S: "a" },
				status: { S: "active" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "filter#1" },
				sk: { S: "b" },
				status: { S: "inactive" },
			},
		});

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			FilterExpression: "#s = :status",
			ExpressionAttributeNames: { "#s": "status" },
			ExpressionAttributeValues: {
				":pk": { S: "filter#1" },
				":status": { S: "active" },
			},
		});

		t.equal(result.Count, 1);
		t.equal(result.Items?.[0]?.status?.S, "active");
	});

	await t.test("scan", async (t) => {
		const { client } = t.context;

		for (let i = 1; i <= 3; i++) {
			await client.putItem({
				TableName: tableName,
				Item: {
					pk: { S: `scan#${i}` },
					sk: { S: "data" },
					value: { N: `${i}` },
				},
			});
		}

		const result = await client.scan({
			TableName: tableName,
		});

		t.ok(result.Items);
		t.ok((result.Count ?? 0) >= 3);
	});

	await t.test("scan with filter", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "scanfilter#1" },
				sk: { S: "data" },
				category: { S: "A" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "scanfilter#2" },
				sk: { S: "data" },
				category: { S: "B" },
			},
		});

		const result = await client.scan({
			TableName: tableName,
			FilterExpression: "category = :cat",
			ExpressionAttributeValues: {
				":cat": { S: "A" },
			},
		});

		t.equal(result.Count, 1);
	});

	await t.test("batchWriteItem and batchGetItem", async (t) => {
		const { client } = t.context;

		await client.batchWriteItem({
			RequestItems: {
				[tableName]: Array.from({ length: 10 }, (_, i) => ({
					PutRequest: {
						Item: {
							pk: { S: `batch#${i}` },
							sk: { S: "data" },
							index: { N: `${i}` },
						},
					},
				})),
			},
		});

		const result = await client.batchGetItem({
			RequestItems: {
				[tableName]: {
					Keys: Array.from({ length: 10 }, (_, i) => ({
						pk: { S: `batch#${i}` },
						sk: { S: "data" },
					})),
				},
			},
		});

		t.ok(result.Responses);
		t.equal(result.Responses?.[tableName]?.length, 10);
	});

	await t.test("batchWriteItem with more than 25 items", async (t) => {
		const { client } = t.context;

		await client.batchWriteItem({
			RequestItems: {
				[tableName]: Array.from({ length: 30 }, (_, i) => ({
					PutRequest: {
						Item: {
							pk: { S: `bigbatch#${i}` },
							sk: { S: "data" },
							index: { N: `${i}` },
						},
					},
				})),
			},
		});

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "bigbatch#29" },
			},
		});

		t.equal(result.Count, 1);
	});

	await t.test("batchWriteItem delete", async (t) => {
		const { client } = t.context;

		await client.batchWriteItem({
			RequestItems: {
				[tableName]: [
					{
						PutRequest: {
							Item: {
								pk: { S: "batchdel#1" },
								sk: { S: "data" },
							},
						},
					},
					{
						PutRequest: {
							Item: {
								pk: { S: "batchdel#2" },
								sk: { S: "data" },
							},
						},
					},
				],
			},
		});

		await client.batchWriteItem({
			RequestItems: {
				[tableName]: [
					{
						DeleteRequest: {
							Key: {
								pk: { S: "batchdel#1" },
								sk: { S: "data" },
							},
						},
					},
				],
			},
		});

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "batchdel#1" },
				sk: { S: "data" },
			},
		});

		t.notOk(result.Item);
	});

	await t.test("transactWriteItems and transactGetItems", async (t) => {
		const { client } = t.context;

		await client.transactWriteItems({
			TransactItems: [
				{
					Put: {
						TableName: tableName,
						Item: {
							pk: { S: "tx#1" },
							sk: { S: "data" },
							name: { S: "Transaction1" },
						},
					},
				},
				{
					Put: {
						TableName: tableName,
						Item: {
							pk: { S: "tx#2" },
							sk: { S: "data" },
							name: { S: "Transaction2" },
						},
					},
				},
			],
		});

		const result = await client.transactGetItems({
			TransactItems: [
				{
					Get: {
						TableName: tableName,
						Key: {
							pk: { S: "tx#1" },
							sk: { S: "data" },
						},
					},
				},
				{
					Get: {
						TableName: tableName,
						Key: {
							pk: { S: "tx#2" },
							sk: { S: "data" },
						},
					},
				},
			],
		});

		t.ok(result.Responses);
		t.equal(result.Responses?.length, 2);
		t.equal(result.Responses?.[0]?.Item?.name?.S, "Transaction1");
		t.equal(result.Responses?.[1]?.Item?.name?.S, "Transaction2");
	});

	await t.test("transactWriteItems with condition check", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "txcond#1" },
				sk: { S: "data" },
				version: { N: "1" },
			},
		});

		await client.transactWriteItems({
			TransactItems: [
				{
					ConditionCheck: {
						TableName: tableName,
						Key: {
							pk: { S: "txcond#1" },
							sk: { S: "data" },
						},
						ConditionExpression: "#v = :version",
						ExpressionAttributeNames: { "#v": "version" },
						ExpressionAttributeValues: { ":version": { N: "1" } },
					},
				},
				{
					Put: {
						TableName: tableName,
						Item: {
							pk: { S: "txcond#2" },
							sk: { S: "data" },
							name: { S: "ConditionalPut" },
						},
					},
				},
			],
		});

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "txcond#2" },
				sk: { S: "data" },
			},
		});

		t.ok(result.Item);
		t.equal(result.Item?.name?.S, "ConditionalPut");
	});

	await t.test("transactWriteItems fails on condition", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "txfail#1" },
				sk: { S: "data" },
				version: { N: "1" },
			},
		});

		await t.rejects(
			client.transactWriteItems({
				TransactItems: [
					{
						ConditionCheck: {
							TableName: tableName,
							Key: {
								pk: { S: "txfail#1" },
								sk: { S: "data" },
							},
							ConditionExpression: "#v = :version",
							ExpressionAttributeNames: { "#v": "version" },
							ExpressionAttributeValues: {
								":version": { N: "999" },
							},
						},
					},
					{
						Put: {
							TableName: tableName,
							Item: {
								pk: { S: "txfail#2" },
								sk: { S: "data" },
							},
						},
					},
				],
			}),
		);
	});

	await t.test("query on GSI", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "gsitest#1" },
				sk: { S: "data" },
				gsi1pk: { S: "category#books" },
				gsi1sk: { S: "2024-01-01" },
				title: { S: "Book A" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "gsitest#2" },
				sk: { S: "data" },
				gsi1pk: { S: "category#books" },
				gsi1sk: { S: "2024-06-01" },
				title: { S: "Book B" },
			},
		});
		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "gsitest#3" },
				sk: { S: "data" },
				gsi1pk: { S: "category#music" },
				gsi1sk: { S: "2024-03-01" },
				title: { S: "Album A" },
			},
		});

		const result = await client.query({
			TableName: tableName,
			IndexName: "gsi1",
			KeyConditionExpression: "gsi1pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "category#books" },
			},
		});

		t.equal(result.Count, 2);
	});

	await t.test("getItem with projection expression", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "proj#1" },
				sk: { S: "data" },
				name: { S: "Test" },
				secret: { S: "hidden" },
			},
		});

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "proj#1" },
				sk: { S: "data" },
			},
			ProjectionExpression: "pk, sk, #n",
			ExpressionAttributeNames: { "#n": "name" },
		});

		t.ok(result.Item);
		t.equal(result.Item?.name?.S, "Test");
		t.notOk(result.Item?.secret);
	});

	await t.test("getItem returns empty for non-existent item", async (t) => {
		const { client } = t.context;

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "nonexistent" },
				sk: { S: "data" },
			},
		});

		t.notOk(result.Item);
	});

	await t.test("query with limit and pagination", async (t) => {
		const { client } = t.context;

		for (let i = 1; i <= 10; i++) {
			await client.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "page#1" },
					sk: { S: `item#${String(i).padStart(3, "0")}` },
					value: { N: `${i}` },
				},
			});
		}

		const firstPage = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "page#1" },
			},
			Limit: 3,
		});

		t.equal(firstPage.Count, 3);
		t.ok(firstPage.LastEvaluatedKey);

		const secondPage = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "page#1" },
			},
			Limit: 3,
			ExclusiveStartKey: firstPage.LastEvaluatedKey,
		});

		t.equal(secondPage.Count, 3);
		t.ok(secondPage.LastEvaluatedKey);
	});

	await t.test("query with ScanIndexForward false", async (t) => {
		const { client } = t.context;

		for (let i = 1; i <= 3; i++) {
			await client.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "desc#1" },
					sk: { S: `item#${String(i).padStart(3, "0")}` },
				},
			});
		}

		const result = await client.query({
			TableName: tableName,
			KeyConditionExpression: "pk = :pk",
			ExpressionAttributeValues: {
				":pk": { S: "desc#1" },
			},
			ScanIndexForward: false,
		});

		t.equal(result.Items?.[0]?.sk?.S, "item#003");
		t.equal(result.Items?.[2]?.sk?.S, "item#001");
	});

	await t.test("consistentRead on getItem", async (t) => {
		const { client } = t.context;

		await client.putItem({
			TableName: tableName,
			Item: {
				pk: { S: "consistent#1" },
				sk: { S: "data" },
				name: { S: "Consistent" },
			},
		});

		const result = await client.getItem({
			TableName: tableName,
			Key: {
				pk: { S: "consistent#1" },
				sk: { S: "data" },
			},
			ConsistentRead: true,
		});

		t.ok(result.Item);
		t.equal(result.Item?.name?.S, "Consistent");
	});
});
