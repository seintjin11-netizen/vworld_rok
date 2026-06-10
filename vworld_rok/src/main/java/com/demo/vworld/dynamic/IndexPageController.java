package com.demo.vworld.dynamic;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Main VWorld/Cesium page using the global hybrid ocean mask.
 */
@Controller
public class IndexPageController {

	@GetMapping({ "/", "/index.do", "/vworldIndex7.do" })
	public String index() {
		return "index";
	}
}
