package com.demo.vworld.ships;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class ShipPositionService {

	private final ConcurrentMap<String, ShipPositionDto> latestByVesselId = new ConcurrentHashMap<String, ShipPositionDto>();
	private final ConcurrentMap<String, Deque<ShipTrackPointDto>> trackByVesselId = new ConcurrentHashMap<String, Deque<ShipTrackPointDto>>();
	private volatile Instant lastReceivedAt;
	private volatile long receivedMessages;

	@Value("${ships.stale-seconds:10800}")
	private long staleSeconds;

	@Value("${ships.track.retention-minutes:60}")
	private long trackRetentionMinutes;

	@Value("${ships.track.max-points-per-vessel:60}")
	private int trackMaxPointsPerVessel;

	@Value("${ships.track.sample-interval-seconds:10}")
	private long trackSampleIntervalSeconds;

	public void upsert(ShipPositionDto position) {
		if (position == null || position.getVesselId() == null
				|| position.getLon() == null || position.getLat() == null) {
			return;
		}
		if (position.getReceivedAt() == null) {
			position.setReceivedAt(Instant.now().toString());
		}
		latestByVesselId.put(position.getVesselId(), position);
		appendTrackPoint(position);
		lastReceivedAt = Instant.now();
		receivedMessages++;
	}

	public List<ShipPositionDto> latest(Double west, Double south, Double east, Double north, int limit) {
		int safeLimit = Math.max(1, Math.min(limit, 100000));
		List<ShipPositionDto> out = new ArrayList<ShipPositionDto>();
		for (ShipPositionDto position : latestByVesselId.values()) {
			if (!insideBbox(position, west, south, east, north)) {
				continue;
			}
			out.add(copyWithStale(position));
		}
		out.sort(new Comparator<ShipPositionDto>() {
			@Override
			public int compare(ShipPositionDto a, ShipPositionDto b) {
				String ar = a.getReceivedAt() == null ? "" : a.getReceivedAt();
				String br = b.getReceivedAt() == null ? "" : b.getReceivedAt();
				return br.compareTo(ar);
			}
		});
		if (out.size() > safeLimit) {
			return new ArrayList<ShipPositionDto>(out.subList(0, safeLimit));
		}
		return out;
	}

	public Map<String, Object> status() {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("storedVessels", latestByVesselId.size());
		out.put("receivedMessages", receivedMessages);
		out.put("lastReceivedAt", lastReceivedAt == null ? null : lastReceivedAt.toString());
		out.put("staleSeconds", staleSeconds);
		out.put("trackVessels", trackByVesselId.size());
		out.put("trackRetentionMinutes", trackRetentionMinutes);
		out.put("trackMaxPointsPerVessel", trackMaxPointsPerVessel);
		out.put("trackSampleIntervalSeconds", trackSampleIntervalSeconds);
		return out;
	}

	public List<ShipTrackPointDto> track(String vesselId, int limit) {
		int safeLimit = Math.max(1, Math.min(limit, 5000));
		Deque<ShipTrackPointDto> source = trackByVesselId.get(vesselId);
		if (source == null) {
			return new ArrayList<ShipTrackPointDto>();
		}
		synchronized (source) {
			pruneTrackPoints(source, Instant.now());
			int skip = Math.max(0, source.size() - safeLimit);
			List<ShipTrackPointDto> out = new ArrayList<ShipTrackPointDto>();
			int index = 0;
			for (ShipTrackPointDto point : source) {
				if (index++ < skip) {
					continue;
				}
				out.add(copyTrackPoint(point));
			}
			return out;
		}
	}

	private ShipPositionDto copyWithStale(ShipPositionDto source) {
		ShipPositionDto copy = new ShipPositionDto();
		copy.setVesselId(source.getVesselId());
		copy.setMmsi(source.getMmsi());
		copy.setName(source.getName());
		copy.setLon(source.getLon());
		copy.setLat(source.getLat());
		copy.setSog(source.getSog());
		copy.setCog(source.getCog());
		copy.setHeading(source.getHeading());
		copy.setNavStatus(source.getNavStatus());
		copy.setSource(source.getSource());
		copy.setTimestamp(source.getTimestamp());
		copy.setReceivedAt(source.getReceivedAt());
		copy.setStale(isStale(source));
		return copy;
	}

	private void appendTrackPoint(ShipPositionDto position) {
		Deque<ShipTrackPointDto> points = trackByVesselId.get(position.getVesselId());
		if (points == null) {
			Deque<ShipTrackPointDto> created = new LinkedList<ShipTrackPointDto>();
			Deque<ShipTrackPointDto> previous = trackByVesselId.putIfAbsent(position.getVesselId(), created);
			points = previous == null ? created : previous;
		}

		Instant now = Instant.now();
		synchronized (points) {
			if (!shouldAppendTrackPoint(points, now)) {
				return;
			}
			ShipTrackPointDto point = new ShipTrackPointDto();
			point.setVesselId(position.getVesselId());
			point.setTimestamp(position.getReceivedAt() == null ? now.toString() : position.getReceivedAt());
			point.setLon(position.getLon());
			point.setLat(position.getLat());
			point.setSog(position.getSog());
			point.setCog(position.getCog());
			point.setHeading(position.getHeading());
			point.setSource(position.getSource());
			points.addLast(point);
			pruneTrackPoints(points, now);
		}
	}

	private boolean shouldAppendTrackPoint(Deque<ShipTrackPointDto> points, Instant now) {
		if (points.isEmpty()) {
			return true;
		}
		if (trackSampleIntervalSeconds <= 0) {
			return true;
		}
		ShipTrackPointDto last = points.peekLast();
		if (last == null || last.getTimestamp() == null) {
			return true;
		}
		try {
			Instant lastTime = Instant.parse(last.getTimestamp());
			return !now.minusSeconds(trackSampleIntervalSeconds).isBefore(lastTime);
		} catch (RuntimeException ex) {
			return true;
		}
	}

	private void pruneTrackPoints(Deque<ShipTrackPointDto> points, Instant now) {
		int maxPoints = Math.max(1, trackMaxPointsPerVessel);
		while (points.size() > maxPoints) {
			points.removeFirst();
		}
		if (trackRetentionMinutes <= 0) {
			return;
		}
		Instant cutoff = now.minusSeconds(trackRetentionMinutes * 60);
		Iterator<ShipTrackPointDto> iterator = points.iterator();
		while (iterator.hasNext()) {
			ShipTrackPointDto point = iterator.next();
			if (point.getTimestamp() == null) {
				continue;
			}
			try {
				if (Instant.parse(point.getTimestamp()).isBefore(cutoff)) {
					iterator.remove();
				}
			} catch (RuntimeException ex) {
				// timestamp가 비정상이면 최근 상태 판단이 어려우므로 max-points 제한에만 맡긴다.
			}
		}
	}

	private ShipTrackPointDto copyTrackPoint(ShipTrackPointDto source) {
		ShipTrackPointDto copy = new ShipTrackPointDto();
		copy.setVesselId(source.getVesselId());
		copy.setTimestamp(source.getTimestamp());
		copy.setLon(source.getLon());
		copy.setLat(source.getLat());
		copy.setSog(source.getSog());
		copy.setCog(source.getCog());
		copy.setHeading(source.getHeading());
		copy.setSource(source.getSource());
		return copy;
	}

	private boolean isStale(ShipPositionDto position) {
		if (position.getReceivedAt() == null) {
			return true;
		}
		try {
			Instant received = Instant.parse(position.getReceivedAt());
			return Instant.now().minusSeconds(staleSeconds).isAfter(received);
		} catch (RuntimeException ex) {
			return true;
		}
	}

	private static boolean insideBbox(ShipPositionDto position,
			Double west, Double south, Double east, Double north) {
		if (west == null || south == null || east == null || north == null) {
			return true;
		}
		double lon = position.getLon();
		double lat = position.getLat();
		if (lat < south || lat > north) {
			return false;
		}
		if (west <= east) {
			return lon >= west && lon <= east;
		}
		return lon >= west || lon <= east;
	}
}
