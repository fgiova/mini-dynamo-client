import { Bench } from "tinybench";
import {
	startBenchmark,
	createMiniClient,
	createAwsSdkClient,
	cleanupTable,
	stopBenchmark,
// @ts-ignore
} from "./helpers/setup.ts";

const tableName = "bench-table";

(async () => {
	let container: Awaited<ReturnType<typeof startBenchmark>>["container"];
	let miniClient: ReturnType<typeof createMiniClient>;
	let awsClient: ReturnType<typeof createAwsSdkClient>;

	try {
		const result = await startBenchmark();
		container = result.container;
		const endpoint = result.endpoint;

		miniClient = createMiniClient(endpoint);
		awsClient = createAwsSdkClient(endpoint);

		console.log("=== Benchmark: mini-dynamo-client vs AWS SDK ===\n");

		// --- 1. putItem ---
		{
			let miniCounter = 0;
			let awsCounter = 0;
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client putItem", async () => {
					await miniClient.putItem({
						TableName: tableName,
						Item: {
							pk: { S: `bench#${miniCounter++}` },
							sk: { S: "data" },
							name: { S: "test" },
							value: { N: "42" },
						},
					});
				})
				.add("aws-sdk putItem", async () => {
					await awsClient.putItem({
						TableName: tableName,
						Item: {
							pk: { S: `bench#${awsCounter++}` },
							sk: { S: "data" },
							name: { S: "test" },
							value: { N: "42" },
						},
					});
				});
			await bench.run();
			console.log("\n--- putItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 2. getItem ---
		{
			await awsClient.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "get#1" },
					sk: { S: "data" },
					name: { S: "test" },
					value: { N: "42" },
				},
			});
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client getItem", async () => {
					await miniClient.getItem({
						TableName: tableName,
						Key: {
							pk: { S: "get#1" },
							sk: { S: "data" },
						},
					});
				})
				.add("aws-sdk getItem", async () => {
					await awsClient.getItem({
						TableName: tableName,
						Key: {
							pk: { S: "get#1" },
							sk: { S: "data" },
						},
					});
				});
			await bench.run();
			console.log("\n--- getItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 3. deleteItem ---
		{
			let miniCounter = 0;
			let awsCounter = 0;
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client deleteItem", async () => {
					const key = `del#mini#${miniCounter++}`;
					await miniClient.putItem({
						TableName: tableName,
						Item: {
							pk: { S: key },
							sk: { S: "data" },
							name: { S: "test" },
						},
					});
					await miniClient.deleteItem({
						TableName: tableName,
						Key: {
							pk: { S: key },
							sk: { S: "data" },
						},
						ReturnValues: "ALL_OLD",
					});
				})
				.add("aws-sdk deleteItem", async () => {
					const key = `del#aws#${awsCounter++}`;
					await awsClient.putItem({
						TableName: tableName,
						Item: {
							pk: { S: key },
							sk: { S: "data" },
							name: { S: "test" },
						},
					});
					await awsClient.deleteItem({
						TableName: tableName,
						Key: {
							pk: { S: key },
							sk: { S: "data" },
						},
						ReturnValues: "ALL_OLD",
					});
				});
			await bench.run();
			console.log("\n--- deleteItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 4. updateItem ---
		{
			await awsClient.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "update#1" },
					sk: { S: "data" },
					name: { S: "test" },
					value: { N: "42" },
				},
			});
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client updateItem", async () => {
					await miniClient.updateItem({
						TableName: tableName,
						Key: {
							pk: { S: "update#1" },
							sk: { S: "data" },
						},
						UpdateExpression: "SET #n = :name",
						ExpressionAttributeNames: {
							"#n": "name",
						},
						ExpressionAttributeValues: {
							":name": { S: "updated" },
						},
					});
				})
				.add("aws-sdk updateItem", async () => {
					await awsClient.updateItem({
						TableName: tableName,
						Key: {
							pk: { S: "update#1" },
							sk: { S: "data" },
						},
						UpdateExpression: "SET #n = :name",
						ExpressionAttributeNames: {
							"#n": "name",
						},
						ExpressionAttributeValues: {
							":name": { S: "updated" },
						},
					});
				});
			await bench.run();
			console.log("\n--- updateItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 5. query ---
		{
			for (let i = 1; i <= 10; i++) {
				await awsClient.putItem({
					TableName: tableName,
					Item: {
						pk: { S: "query#1" },
						sk: { S: `item#${String(i).padStart(3, "0")}` },
						name: { S: "test" },
						value: { N: String(i) },
					},
				});
			}
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client query", async () => {
					await miniClient.query({
						TableName: tableName,
						KeyConditionExpression: "pk = :pk",
						ExpressionAttributeValues: {
							":pk": { S: "query#1" },
						},
					});
				})
				.add("aws-sdk query", async () => {
					await awsClient.query({
						TableName: tableName,
						KeyConditionExpression: "pk = :pk",
						ExpressionAttributeValues: {
							":pk": { S: "query#1" },
						},
					});
				});
			await bench.run();
			console.log("\n--- query ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 6. scan ---
		{
			for (let i = 1; i <= 20; i++) {
				await awsClient.putItem({
					TableName: tableName,
					Item: {
						pk: { S: `scan#${i}` },
						sk: { S: "data" },
						category: { S: i % 2 === 0 ? "A" : "B" },
						name: { S: "test" },
					},
				});
			}
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client scan", async () => {
					await miniClient.scan({
						TableName: tableName,
						FilterExpression: "category = :cat",
						ExpressionAttributeValues: {
							":cat": { S: "A" },
						},
					});
				})
				.add("aws-sdk scan", async () => {
					await awsClient.scan({
						TableName: tableName,
						FilterExpression: "category = :cat",
						ExpressionAttributeValues: {
							":cat": { S: "A" },
						},
					});
				});
			await bench.run();
			console.log("\n--- scan ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 7. batchWriteItem ---
		{
			let miniCounter = 0;
			let awsCounter = 0;
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client batchWriteItem", async () => {
					const putRequests = [];
					for (let i = 0; i < 10; i++) {
						putRequests.push({
							PutRequest: {
								Item: {
									pk: { S: `batchwrite#mini#${miniCounter++}` },
									sk: { S: "data" },
									name: { S: "test" },
									value: { N: String(i) },
								},
							},
						});
					}
					await miniClient.batchWriteItem({
						RequestItems: {
							[tableName]: putRequests,
						},
					});
				})
				.add("aws-sdk batchWriteItem", async () => {
					const putRequests = [];
					for (let i = 0; i < 10; i++) {
						putRequests.push({
							PutRequest: {
								Item: {
									pk: { S: `batchwrite#aws#${awsCounter++}` },
									sk: { S: "data" },
									name: { S: "test" },
									value: { N: String(i) },
								},
							},
						});
					}
					await awsClient.batchWriteItem({
						RequestItems: {
							[tableName]: putRequests,
						},
					});
				});
			await bench.run();
			console.log("\n--- batchWriteItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 8. batchGetItem ---
		{
			for (let i = 0; i < 10; i++) {
				await awsClient.putItem({
					TableName: tableName,
					Item: {
						pk: { S: `batchget#${i}` },
						sk: { S: "data" },
						name: { S: "test" },
						value: { N: String(i) },
					},
				});
			}
			const keys: Array<{ pk: { S: string }; sk: { S: string } }> = [];
			for (let i = 0; i < 10; i++) {
				keys.push({
					pk: { S: `batchget#${i}` },
					sk: { S: "data" },
				});
			}
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client batchGetItem", async () => {
					await miniClient.batchGetItem({
						RequestItems: {
							[tableName]: {
								Keys: keys,
							},
						},
					});
				})
				.add("aws-sdk batchGetItem", async () => {
					await awsClient.batchGetItem({
						RequestItems: {
							[tableName]: {
								Keys: keys,
							},
						},
					});
				});
			await bench.run();
			console.log("\n--- batchGetItem ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 9. transactWriteItems ---
		{
			let miniCounter = 0;
			let awsCounter = 0;
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client transactWriteItems", async () => {
					const c = miniCounter++;
					await miniClient.transactWriteItems({
						TransactItems: [
							{
								Put: {
									TableName: tableName,
									Item: {
										pk: { S: `txwrite#mini#${c}#a` },
										sk: { S: "data" },
										name: { S: "test" },
									},
								},
							},
							{
								Put: {
									TableName: tableName,
									Item: {
										pk: { S: `txwrite#mini#${c}#b` },
										sk: { S: "data" },
										name: { S: "test" },
									},
								},
							},
						],
					});
				})
				.add("aws-sdk transactWriteItems", async () => {
					const c = awsCounter++;
					await awsClient.transactWriteItems({
						TransactItems: [
							{
								Put: {
									TableName: tableName,
									Item: {
										pk: { S: `txwrite#aws#${c}#a` },
										sk: { S: "data" },
										name: { S: "test" },
									},
								},
							},
							{
								Put: {
									TableName: tableName,
									Item: {
										pk: { S: `txwrite#aws#${c}#b` },
										sk: { S: "data" },
										name: { S: "test" },
									},
								},
							},
						],
					});
				});
			await bench.run();
			console.log("\n--- transactWriteItems ---");
			console.table(bench.table());
			await cleanupTable(tableName, endpoint);
		}

		// --- 10. transactGetItems ---
		{
			await awsClient.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "txget#1" },
					sk: { S: "data" },
					name: { S: "test" },
					value: { N: "1" },
				},
			});
			await awsClient.putItem({
				TableName: tableName,
				Item: {
					pk: { S: "txget#2" },
					sk: { S: "data" },
					name: { S: "test" },
					value: { N: "2" },
				},
			});
			const bench = new Bench({ time: 5000, warmupTime: 1000 });
			bench
				.add("mini-dynamo-client transactGetItems", async () => {
					await miniClient.transactGetItems({
						TransactItems: [
							{
								Get: {
									TableName: tableName,
									Key: {
										pk: { S: "txget#1" },
										sk: { S: "data" },
									},
								},
							},
							{
								Get: {
									TableName: tableName,
									Key: {
										pk: { S: "txget#2" },
										sk: { S: "data" },
									},
								},
							},
						],
					});
				})
				.add("aws-sdk transactGetItems", async () => {
					await awsClient.transactGetItems({
						TransactItems: [
							{
								Get: {
									TableName: tableName,
									Key: {
										pk: { S: "txget#1" },
										sk: { S: "data" },
									},
								},
							},
							{
								Get: {
									TableName: tableName,
									Key: {
										pk: { S: "txget#2" },
										sk: { S: "data" },
									},
								},
							},
						],
					});
				});
			await bench.run();
			console.log("\n--- transactGetItems ---");
			console.table(bench.table());
		}

		console.log("\n=== Benchmark complete ===");
	} catch (error) {
		console.error("Benchmark failed:", error);
	} finally {
		await stopBenchmark(container!, miniClient!, awsClient!);
		process.exit(0);
	}
})();
