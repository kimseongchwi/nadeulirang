package com.nadeulirang.collect;

import java.io.IOException;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.List;

import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;

import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.ErrorHandler;
import org.xml.sax.InputSource;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

import com.nadeulirang.collect.TourApiResponse.Page;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * 한눈에보는문화정보 응답 본문(XML)을 읽어 행 목록으로 바꾼다(docs/data.md '응답 형식').
 *
 * 문제: 이 원천만 XML로 응답한다. 다른 원천의 가공·저장 코드는 JSON 행을 받는다.
 * 흐름: XML → item마다 {필드 이름: 글자}인 JSON 객체 → 다른 원천과 같은 {@link Page}. 그래서 원문 저장과 매퍼가 같은 틀을 쓴다.
 * 선택: XML 읽기는 JDK에 들어 있는 것을 쓴다(의존성을 더하지 않는다). DOCTYPE이 있는 문서는 읽지 않는다(외부 개체를 끌어오는 공격을 막는다).
 *       상세(detail2)에는 totalCount가 없어서 행 수를 건수로 본다.
 */
public final class CultureResponse {

	private static final ObjectMapper JSON = new ObjectMapper();

	private CultureResponse() {
	}

	public static Page parse(String body) {
		Element root = root(body);
		if (root.getTagName().equals("OpenAPI_ServiceResponse")) {
			throw new SourceException(code(text(child(root, "cmmMsgHeader"), "returnReasonCode")));
		}
		if (!root.getTagName().equals("response")) {
			throw new SourceException("INVALID");
		}
		String resultCode = text(child(root, "header"), "resultCode");
		if (resultCode == null) {
			throw new SourceException("INVALID");
		}
		if (resultCode.equals("03")) {
			return new Page(0, List.of());
		}
		if (!resultCode.equals("00")) {
			throw new SourceException(code(resultCode));
		}
		Element bodyElement = child(root, "body");
		Element itemsElement = child(bodyElement, "items");
		if (itemsElement == null) {
			throw new SourceException("INVALID");
		}
		List<JsonNode> items = new ArrayList<>();
		for (Node node = itemsElement.getFirstChild(); node != null; node = node.getNextSibling()) {
			if (node instanceof Element item && item.getTagName().equals("item")) {
				items.add(toJson(item));
			}
		}
		String total = text(bodyElement, "totalCount");
		int totalCount = items.size();
		if (total != null) {
			if (!total.matches("[0-9]{1,9}")) {
				throw new SourceException("INVALID");
			}
			totalCount = Integer.parseInt(total);
		}
		if (items.size() > TourApiResponse.MAX_ROWS || items.size() > totalCount || (totalCount > 0 && items.isEmpty())) {
			throw new SourceException("INVALID");
		}
		return new Page(totalCount, items);
	}

	private static Element root(String body) {
		try {
			DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
			factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			factory.setXIncludeAware(false);
			factory.setExpandEntityReferences(false);
			DocumentBuilder builder = factory.newDocumentBuilder();
			// 기본 처리기는 오류를 화면에 찍는다. 원문 조각이 로그에 남지 않게 그냥 던지게 한다.
			builder.setErrorHandler(new ErrorHandler() {
				@Override
				public void warning(SAXParseException e) {
				}

				@Override
				public void error(SAXParseException e) throws SAXException {
					throw e;
				}

				@Override
				public void fatalError(SAXParseException e) throws SAXException {
					throw e;
				}
			});
			Document document = builder.parse(new InputSource(new StringReader(body == null ? "" : body)));
			return document.getDocumentElement();
		}
		catch (SAXException | IOException | ParserConfigurationException e) {
			throw new SourceException("INVALID");
		}
	}

	/** item의 자식 요소를 {이름: 글자}로 옮긴다. 값이 없는 요소는 빈 글자다. */
	private static ObjectNode toJson(Element item) {
		ObjectNode row = JSON.createObjectNode();
		for (Node node = item.getFirstChild(); node != null; node = node.getNextSibling()) {
			if (node instanceof Element field) {
				row.put(field.getTagName(), field.getTextContent());
			}
		}
		return row;
	}

	private static Element child(Element parent, String name) {
		if (parent == null) {
			return null;
		}
		for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
			if (node instanceof Element element && element.getTagName().equals(name)) {
				return element;
			}
		}
		return null;
	}

	private static String text(Element parent, String name) {
		Element element = child(parent, name);
		return element == null ? null : element.getTextContent().trim();
	}

	private static String code(String code) {
		return code != null && code.matches("[0-9A-Za-z_]{1,20}") ? code : "INVALID";
	}

}
