import { DynamoDB } from "@aws-sdk/client-dynamodb";
import { GenericContainer, Wait, type StartedTestContainer } from "testcontainers";

// Use require() for the built CJS module
const { MiniDynamoClient } = require("../../dist/cjs/index.js");

export async function startBenchmark(): Promise<{ container: StartedTestContainer; endpoint: string }> {
	const container = await new GenericContainer("localstack/localstack:latest")
		.withExposedPorts(4566)
		.withEnvironment({
			SERVICES: "dynamodb",
			DEBUG: "1",
			DOCKER_HOST: "unix:///var/run/docker.sock",
			NODE_TLS_REJECT_UNAUTHORIZED: "0",
			HOSTNAME: "localhost",
			AWS_DEFAULT_REGION: "eu-central-1",
		})
		.withBindMounts([
			{
				source: "/var/run/docker.sock",
				target: "/var/run/docker.sock",
			},
		])
		.withWaitStrategy(Wait.forListeningPorts())
		.start();

	const port = container.getMappedPort(4566);
	const host = container.getHost();
	const endpoint = `http://${host}:${port}`;

	process.env.AWS_REGION = "eu-central-1";
	process.env.AWS_ACCESS_KEY_ID = "AWS_ACCESS_KEY_ID";
	process.env.AWS_SECRET_ACCESS_KEY = "AWS_SECRET_ACCESS_KEY";

	const dynamodb = new DynamoDB({ endpoint });
	await dynamodb.createTable({
		TableName: "bench-table",
		KeySchema: [
			{ AttributeName: "pk", KeyType: "HASH" },
			{ AttributeName: "sk", KeyType: "RANGE" },
		],
		AttributeDefinitions: [
			{ AttributeName: "pk", AttributeType: "S" },
			{ AttributeName: "sk", AttributeType: "S" },
			{ AttributeName: "gsi1pk", AttributeType: "S" },
			{ AttributeName: "gsi1sk", AttributeType: "S" },
		],
		GlobalSecondaryIndexes: [
			{
				IndexName: "gsi1",
				KeySchema: [
					{ AttributeName: "gsi1pk", KeyType: "HASH" },
					{ AttributeName: "gsi1sk", KeyType: "RANGE" },
				],
				Projection: { ProjectionType: "ALL" },
			},
		],
		BillingMode: "PAY_PER_REQUEST",
	});

	return { container, endpoint };
}

export function createMiniClient(endpoint: string) {
	return new MiniDynamoClient("eu-central-1", endpoint);
}

export function createAwsSdkClient(endpoint: string): DynamoDB {
	return new DynamoDB({ endpoint });
}

export async function cleanupTable(tableName: string, endpoint: string): Promise<void> {
	const dynamodb = new DynamoDB({ endpoint });
	const scanResult = await dynamodb.scan({ TableName: tableName });
	if (scanResult.Items && scanResult.Items.length > 0) {
		const deleteRequests = scanResult.Items.map((item) => ({
			DeleteRequest: {
				Key: {
					pk: item.pk,
					sk: item.sk,
				},
			},
		}));
		// BatchWriteItem supports max 25 items per request
		for (let i = 0; i < deleteRequests.length; i += 25) {
			const batch = deleteRequests.slice(i, i + 25);
			await dynamodb.batchWriteItem({
				RequestItems: {
					[tableName]: batch,
				},
			});
		}
	}
}

export async function stopBenchmark(
	container: StartedTestContainer,
	miniClient: InstanceType<typeof MiniDynamoClient>,
	awsClient: DynamoDB,
): Promise<void> {
	await miniClient.destroy();
	awsClient.destroy();
	await container.stop();
}
