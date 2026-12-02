package com.priya.progressivedelivery.application;

import com.priya.progressivedelivery.common.ApplicationAlreadyExistsException;
import com.priya.progressivedelivery.common.ApplicationNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class ApplicationService {

    private final ApplicationRepository applicationRepository;

    public ApplicationService(ApplicationRepository applicationRepository) {
        this.applicationRepository = applicationRepository;
    }

    public ApplicationResponse register(CreateApplicationRequest request) {
        if (applicationRepository.existsByNameAndNamespace(request.name(), request.namespace())) {
            throw new ApplicationAlreadyExistsException(request.name(), request.namespace());
        }

        Application application = new Application(
                request.name(),
                request.namespace(),
                request.targetDeployment()
        );

        return ApplicationResponse.from(applicationRepository.save(application));
    }

    @Transactional(readOnly = true)
    public List<ApplicationResponse> findAll() {
        return applicationRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(ApplicationResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public ApplicationResponse findById(UUID id) {
        return applicationRepository.findById(id)
                .map(ApplicationResponse::from)
                .orElseThrow(() -> new ApplicationNotFoundException(id));
    }
}
