package com.nadeulirang.admin;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.nadeulirang.place.PlaceQueries;
import com.nadeulirang.place.PlaceQueries.Card;

/**
 * 로그인한 사람의 북마크를 기기끼리 맞춘다(테이블 user_bookmark, 웹은 lib/saved-sync.ts).
 *
 * 흐름: 기기가 아직 보내지 않은 변경(더함·뺌)만 보낸다 → 계정에 반영한다 → 계정의 북마크 전체를 카드 값과 함께 돌려준다 → 기기는 그것으로 바꾼다.
 * 선택: 기기의 목록 전체를 받아 덮어쓰지 않는다. 그러면 오래 켜지 않은 기기가 다른 기기에서 뺀 것을 되살리거나 더한 것을 지운다.
 *       owner는 그 기기의 북마크가 어느 계정의 것인지다. 다른 사람의 것이면 변경을 반영하지 않고 이 계정의 북마크만 준다.
 */
@Service
class Bookmarks {

	/** 한 계정에 담을 수 있는 수이자 한 번에 보낼 수 있는 변경 수. */
	static final int MAX = 2000;

	/** @param savedAt 북마크한 시각. null이면 뺀 것이다 */
	record Change(long id, OffsetDateTime savedAt) {
	}

	/** @param owner 기기의 북마크를 마지막으로 맞춘 계정. null이면 로그인하지 않고 담은 것이라 이 계정에 합친다 */
	record Sync(Long owner, List<Change> changes) {
	}

	record Item(OffsetDateTime savedAt, Card card) {
	}

	record Synced(long account, List<Item> items) {
	}

	private final JdbcClient jdbc;
	private final PlaceQueries places;

	Bookmarks(JdbcClient jdbc, PlaceQueries places) {
		this.jdbc = jdbc;
		this.places = places;
	}

	@Transactional
	Synced sync(long userId, Sync sync, OffsetDateTime now) {
		if (sync.changes() == null || sync.changes().size() > MAX) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
		if (accepts(sync.owner(), userId)) {
			sync.changes().forEach(change -> apply(userId, change, now));
		}
		Map<Long, OffsetDateTime> saved = new LinkedHashMap<>();
		jdbc.sql("select place_id, saved_at from user_bookmark where user_id = :userId order by saved_at, place_id").param("userId", userId)
				.query((rs, rowNum) -> saved.put(rs.getLong("place_id"), rs.getObject("saved_at", OffsetDateTime.class))).list();
		if (saved.size() > MAX) {
			// 되돌린다. 기기의 북마크는 그대로 남는다.
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
		Map<Long, Card> cards = places.cards(saved.keySet());
		// 관리자가 숨겼거나 끝난 지 오래된 곳은 상세에서도 없는 곳이라 주지 않는다. 기록은 남아 다시 보이게 되면 돌아온다.
		List<Item> items = saved.entrySet().stream().filter(entry -> cards.containsKey(entry.getKey()))
				.map(entry -> new Item(entry.getValue(), cards.get(entry.getKey()))).toList();
		return new Synced(userId, items);
	}

	static boolean accepts(Long owner, long userId) {
		return owner == null || owner == userId;
	}

	/** 기기의 시계가 앞서 있어도 앞날에 담은 것이 되지 않게 한다. */
	static OffsetDateTime savedAt(OffsetDateTime given, OffsetDateTime now) {
		return given.isAfter(now) ? now : given;
	}

	private void apply(long userId, Change change, OffsetDateTime now) {
		if (change.savedAt() == null) {
			jdbc.sql("delete from user_bookmark where user_id = :userId and place_id = :id").param("userId", userId).param("id", change.id())
					.update();
			return;
		}
		// 없는 곳(지운 공고)은 담지 않는다. 이미 있으면 먼저 담은 때를 지킨다.
		jdbc.sql("""
				insert into user_bookmark (user_id, place_id, saved_at) select :userId, id, :savedAt from place where id = :id
				on conflict do nothing""").param("userId", userId).param("id", change.id())
				.param("savedAt", savedAt(change.savedAt(), now)).update();
	}

}
