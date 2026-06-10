package com.demo.vworld.ships;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.util.concurrent.ListenableFuture;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

@Component
public class AisStreamClient extends AbstractWebSocketHandler implements DisposableBean {

	private static final Logger log = LoggerFactory.getLogger(AisStreamClient.class);

	private final ObjectMapper objectMapper;
	private final ShipPositionService shipPositionService;
	private final ScheduledExecutorService reconnectExecutor = Executors.newSingleThreadScheduledExecutor();
	private final AtomicBoolean reconnectScheduled = new AtomicBoolean(false);
	private final AtomicBoolean shuttingDown = new AtomicBoolean(false);

	private volatile WebSocketSession session;
	private volatile boolean everStarted;
	private volatile String lastConnectedAt;
	private volatile String lastError;
	private volatile String lastMessageType;
	private volatile String lastPayloadSnippet;
	private volatile long rawMessages;
	private volatile long storedPositionMessages;
	private volatile long ignoredMessages;

	@Value("${aisstream.enabled:false}")
	private boolean enabled;

	@Value("${aisstream.api-key:${AISSTREAM_API_KEY:}}")
	private String apiKey;

	@Value("${aisstream.url:wss://stream.aisstream.io/v0/stream}")
	private String webSocketUrl;

	@Value("${aisstream.bounding-boxes:34.8,128.7,35.4,129.6}")
	private String boundingBoxes;

	@Value("${aisstream.reconnect-seconds:15}")
	private long reconnectSeconds;

	public AisStreamClient(ObjectMapper objectMapper, ShipPositionService shipPositionService) {
		this.objectMapper = objectMapper;
		this.shipPositionService = shipPositionService;
	}

	@EventListener(ApplicationReadyEvent.class)
	public void startWhenReady() {
		if (!enabled) {
			log.info("AISStream client disabled. Set aisstream.enabled=true and AISSTREAM_API_KEY to enable it.");
			return;
		}
		if (apiKey == null || apiKey.trim().isEmpty()) {
			lastError = "AISStream API key is empty";
			log.warn("AISStream enabled, but AISSTREAM_API_KEY/aisstream.api-key is empty.");
			return;
		}
		connect();
	}

	public boolean isEnabled() {
		return enabled;
	}

	public boolean isConnected() {
		WebSocketSession current = session;
		return current != null && current.isOpen();
	}

	public String getLastConnectedAt() {
		return lastConnectedAt;
	}

	public String getLastError() {
		return lastError;
	}

	public String getBoundingBoxes() {
		return boundingBoxes;
	}

	public String getLastMessageType() {
		return lastMessageType;
	}

	public String getLastPayloadSnippet() {
		return lastPayloadSnippet;
	}

	public long getRawMessages() {
		return rawMessages;
	}

	public long getStoredPositionMessages() {
		return storedPositionMessages;
	}

	public long getIgnoredMessages() {
		return ignoredMessages;
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) throws Exception {
		this.session = session;
		this.everStarted = true;
		this.lastConnectedAt = Instant.now().toString();
		this.lastError = null;
		this.reconnectScheduled.set(false);
		log.info("AISStream connected: {}", webSocketUrl);
		session.sendMessage(new TextMessage(buildSubscriptionMessage()));
	}

	@Override
	protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
		handlePayload(message.getPayload());
	}

	@Override
	protected void handleBinaryMessage(WebSocketSession session, BinaryMessage message) throws Exception {
		byte[] bytes = new byte[message.getPayload().remaining()];
		message.getPayload().get(bytes);
		handlePayload(new String(bytes, StandardCharsets.UTF_8));
	}

	private void handlePayload(String payload) throws Exception {
		rawMessages++;
		lastPayloadSnippet = abbreviate(payload, 320);
		JsonNode root = objectMapper.readTree(payload);
		lastMessageType = root.path("MessageType").asText(null);
		ShipPositionDto position = AisMessageMapper.fromAisStream(root);
		if (position != null) {
			shipPositionService.upsert(position);
			storedPositionMessages++;
		} else {
			ignoredMessages++;
			if (ignoredMessages <= 5) {
				log.info("AISStream message ignored. type={}, payload={}", lastMessageType, lastPayloadSnippet);
			}
		}
	}

	@Override
	public void handleTransportError(WebSocketSession session, Throwable exception) throws Exception {
		lastError = exception == null ? "unknown transport error" : exception.getMessage();
		log.warn("AISStream transport error: {}", lastError);
		closeQuietly(session);
		scheduleReconnect();
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) throws Exception {
		this.session = null;
		log.warn("AISStream closed: {}", status);
		scheduleReconnect();
	}

	@Override
	public void destroy() {
		shuttingDown.set(true);
		closeQuietly(session);
		reconnectExecutor.shutdownNow();
	}

	private void connect() {
		if (shuttingDown.get()) {
			return;
		}
		try {
			StandardWebSocketClient client = new StandardWebSocketClient();
			ListenableFuture<WebSocketSession> future = client.doHandshake(this, webSocketUrl);
			future.addCallback(new org.springframework.util.concurrent.ListenableFutureCallback<WebSocketSession>() {
				@Override
				public void onSuccess(WebSocketSession result) {
					// afterConnectionEstablished handles state and subscription.
				}

				@Override
				public void onFailure(Throwable ex) {
					lastError = ex == null ? "connection failed" : ex.getMessage();
					log.warn("AISStream connection failed: {}", lastError);
					scheduleReconnect();
				}
			});
		} catch (RuntimeException ex) {
			lastError = ex.getMessage();
			log.warn("AISStream connection setup failed: {}", lastError);
			scheduleReconnect();
		}
	}

	private void scheduleReconnect() {
		if (!enabled || shuttingDown.get() || !everStarted && (apiKey == null || apiKey.trim().isEmpty())) {
			return;
		}
		if (!reconnectScheduled.compareAndSet(false, true)) {
			return;
		}
		reconnectExecutor.schedule(new Runnable() {
			@Override
			public void run() {
				reconnectScheduled.set(false);
				if (!shuttingDown.get() && enabled) {
					connect();
				}
			}
		}, Math.max(1L, reconnectSeconds), TimeUnit.SECONDS);
	}

	private String buildSubscriptionMessage() {
		ObjectNode root = objectMapper.createObjectNode();
		root.put("APIKey", apiKey);
		root.set("BoundingBoxes", buildBoundingBoxesNode());
		ArrayNode filters = objectMapper.createArrayNode();
		filters.add("PositionReport");
		root.set("FilterMessageTypes", filters);
		return root.toString();
	}

	private ArrayNode buildBoundingBoxesNode() {
		ArrayNode out = objectMapper.createArrayNode();
		List<double[]> boxes = parseBoundingBoxes();
		for (double[] box : boxes) {
			ArrayNode bbox = objectMapper.createArrayNode();
			ArrayNode sw = objectMapper.createArrayNode();
			sw.add(box[0]);
			sw.add(box[1]);
			ArrayNode ne = objectMapper.createArrayNode();
			ne.add(box[2]);
			ne.add(box[3]);
			bbox.add(sw);
			bbox.add(ne);
			out.add(bbox);
		}
		return out;
	}

	private List<double[]> parseBoundingBoxes() {
		List<double[]> boxes = new ArrayList<double[]>();
		String raw = boundingBoxes == null ? "" : boundingBoxes.trim();
		if (!raw.isEmpty()) {
			String[] parts = raw.split(";");
			for (String part : parts) {
				String[] nums = part.trim().split(",");
				if (nums.length != 4) {
					continue;
				}
				try {
					boxes.add(new double[] { Double.parseDouble(nums[0].trim()), Double.parseDouble(nums[1].trim()),
							Double.parseDouble(nums[2].trim()), Double.parseDouble(nums[3].trim()) });
				} catch (NumberFormatException ex) {
					log.warn("Invalid AISStream bounding box ignored: {}", part);
				}
			}
		}
		if (boxes.isEmpty()) {
			boxes.add(new double[] { 34.8, 128.7, 35.4, 129.6 });
		}
		return boxes;
	}

	private void closeQuietly(WebSocketSession target) {
		if (target == null) {
			return;
		}
		try {
			if (target.isOpen()) {
				target.close();
			}
		} catch (Exception ex) {
			log.debug("AISStream close ignored: {}", ex.getMessage());
		}
	}

	private static String abbreviate(String value, int maxLength) {
		if (value == null || value.length() <= maxLength) {
			return value;
		}
		return value.substring(0, maxLength) + "...";
	}
}
